// The instruments of the Music Room that are more than an oscillator and an envelope (musicEngine.js holds those), its drum kits, and
// the catalogue the voice list is made from. Three ways to make one:
//   plucked and struck things are worked out once per four semitones as a short recording, kept, and played at the right speed
//   blown and sung things run live, so a note lasts as long as it is drawn
//   every instrument that exists in the world is a real recording where a free one was to be had (rec/<id>.js, made by
//   dev/audio/takes.py, fetched the first time it is wanted)
// A voice is (out, time, frequency, seconds, volume). How loud each one is lives in levels.js, measured, so that all are equal by default.
import { tone, noise } from './core.js';

const RATE = 44100, TAU = Math.PI * 2;
// ---------------------------------------------------------------- recordings
const takes = new Map(), buffers = new WeakMap(); // key -> samples; sound device -> key -> AudioBuffer
function bufferFor(c, key, make) {
  let own = buffers.get(c); if (!own) buffers.set(c, own = new Map());
  let b = own.get(key); if (b) return b;
  let d = takes.get(key); if (!d) takes.set(key, d = finish(make()));
  b = c.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); own.set(key, b); return b;
}
// full scale, no thump at the start or the end
function finish(d) {
  let peak = 1e-9; for (const x of d) peak = Math.max(peak, Math.abs(x));
  const n = d.length, out = Math.min(n, 1500);
  for (let i = 0; i < n; i++) d[i] *= (n - i < out ? (n - i) / out : 1) / peak;
  return d;
}
const dice = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const zoneOf = (f) => Math.round(12 * Math.log2(f / 440) / 4) * 4, hzOf = (z) => 440 * 2 ** (z / 12);
const TAKES = {}; // id -> f -> samples
// ring: the note sounds on after its end, as a kalimba does; otherwise a damper stops it within `damp` seconds
const taken = (id, make, { damp = 0.09, ring = false } = {}) => {
  TAKES[id] = make;
  return (o, t, f, d, v) => {
    const c = o.context, z = zoneOf(f), s = c.createBufferSource(), g = c.createGain();
    s.buffer = bufferFor(c, id + z, () => make(hzOf(z))); s.playbackRate.value = f / hzOf(z);
    const whole = s.buffer.length / RATE / s.playbackRate.value, end = ring ? whole : Math.min(whole, d + damp * 5);
    g.gain.setValueAtTime(v, t); if (end < whole) g.gain.setTargetAtTime(0, t + d, damp);
    s.connect(g); g.connect(o); s.onended = () => { s.onended = null; g.disconnect(); }; s.start(t); s.stop(t + end);
  };
};
// ---- real recordings: [{ f, k, samples, on (seconds before it sounds), loop, secs }] once they are here
const REAL = new Set(), real = new Map(), fetching = new Map(), lost = new Set();
const unpack = async (mp3) => {
  const c = new (globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext)(1, 1, RATE), text = atob(mp3), bytes = Uint8Array.from(text, (x) => x.charCodeAt(0));
  const d = (await new Promise((ok, no) => { c.decodeAudioData(bytes.buffer, ok, no)?.catch?.(no); })).getChannelData(0); // some browsers leave the encoder's silence at the front, so look for the sound
  let top = 0; for (const x of d) top = Math.max(top, Math.abs(x)); let on = 0; while (Math.abs(d[on]) <= 0.05 * top) on++;
  return { samples: d, on: on / RATE };
};
// Resolves once every one of these voices can play. Voices that are computed are always ready. Each instrument is a file of its own,
// fetched the first time one of these is asked for.
export function ready(ids) {
  if (!(globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext)) return Promise.resolve();
  return Promise.all([...new Set(ids)].filter((id) => REAL.has(id) && !real.has(id)).map((id) => {
    if (!fetching.has(id)) fetching.set(id, import(`./rec/${id}.js`).then(async ({ default: set }) => { real.set(id, await Promise.all(set.map(async ({ mp3, ...take }, i) => ({ ...take, key: id + i, ...await unpack(mp3) })))); lost.delete(id); })
      .catch((e) => { fetching.delete(id); lost.add(id); console.warn('instrument recording', id, e); }));
    return fetching.get(id);
  }));
}
// what plays when an instrument's file cannot be had: its old formula (musicEngine.js)
export const STAND_IN = {};
// up: octaves above the written note. each: how far one note may stray from the last, in cents. The takes nearest in pitch, or for a word
// nearest in length, are used in turn, so that a repeated note is not the same sound twice. ring: a note is never cut short.
// A take with `off` is the sound of letting go: it follows the note, that loud.
const recorded = (id, { damp = 0.05, ring = false, up = 0, each = 0 } = {}) => {
  REAL.add(id); let turn = 0;
  const play = (o, t, f, d, v, late = 0, letGo = null) => {
    const c = o.context, all = real.get(id), set = all.filter((a) => !a.off), far = (a) => (a.secs ? Math.abs(Math.log(a.secs * a.f / f / Math.max(0.2, d))) + 0.6 * Math.abs(Math.log2(a.f / f)) : Math.abs(Math.log2(a.f / f) * (a.f > f ? 1 : 1.3)));
    const least = Math.min(...set.map(far)), near = set.filter((a) => far(a) < least + (a.secs ? 0.05 : ring ? 0.05 : 1e-6)), a = letGo || near[++turn % near.length];
    const s = c.createBufferSource(), g = c.createGain(), rate = f / a.f * 2 ** (each * [0, 0.8, -0.6, 0.3, -1, 0.5, -0.2][turn % 7] / 1200), from = Math.max(0, a.on - 0.003) + late * rate;
    let b = buffers.get(c)?.get(a.key); if (!b) { b = c.createBuffer(1, a.samples.length, RATE); b.getChannelData(0).set(a.samples); if (!buffers.has(c)) buffers.set(c, new Map()); buffers.get(c).set(a.key, b); }
    s.buffer = b; s.playbackRate.value = rate; if (a.loop) { s.loop = true; s.loopStart = a.on + a.loop[0]; s.loopEnd = a.on + a.loop[1]; }
    const whole = a.loop ? Infinity : (b.duration - from) / rate, end = ring ? whole : Math.min(whole, d + damp * 5);
    v *= a.k; if (late) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); } else g.gain.setValueAtTime(v, t);
    if (end < whole) g.gain.setTargetAtTime(0, t + Math.max(0.02, d), damp);
    s.connect(g); g.connect(o); s.onended = () => { s.onended = null; g.disconnect(); }; s.start(t, from); s.stop(t + end);
    const off = !letGo && all.find((a) => a.off); if (off) play(o, t + Math.max(0.02, d), f, 1, v * off.off, 0, off);
  };
  return (o, t, f, d, v) => {
    f *= 2 ** up; if (real.has(id)) return play(o, t, f, d, v);
    if (lost.has(id) && STAND_IN[id]) { STAND_IN[id](o, t, f / 2 ** up, d, v); return void ready([id]); }
    ready([id]).then(() => { const now = o.context.currentTime, late = Math.max(0, now - t); if (real.has(id) && o.context.state !== 'closed' && late < Math.max(0.3, ring ? 0 : d - 0.05)) play(o, t + late, f, Math.max(0.1, d - late), v, late); }); // the first note of all joins in as soon as it can
  };
};
// Work out the recordings a song will need before its first note, so that none is made in the middle of play.
export function prepare(c, id, f) { if (REAL.has(id)) { ready([id]); return true; } if (TAKES[id]) { const z = zoneOf(f); bufferFor(c, id + z, () => TAKES[id](hzOf(z))); return true; } return false; }

// a sum of ringing partials: [ratio, loudness, seconds to fade by 60 dB]
function ringing(secs, f, partials, { attack = 0.001, hit = 0, hitHz = 3000, seed = 7 } = {}) {
  const n = Math.floor(secs * RATE), d = new Float32Array(n);
  for (const [r, a, len] of partials) {
    const w = TAU * f * r / RATE; if (w > 2.8) continue;
    const k = Math.exp(-6.9 / (len * RATE)), c = 2 * Math.cos(w) * k, kk = k * k; let y1 = 0, y2 = -a * Math.sin(w) / k;
    for (let i = 0; i < n; i++) { const y = c * y1 - kk * y2; y2 = y1; y1 = y; d[i] += y; } // a decaying sine, one multiply at a time
  }
  if (hit) { const r = dice(seed); let lo = 0; const k = 1 - Math.exp(-TAU * hitHz / RATE), m = Math.min(n, 0.02 * RATE); for (let i = 0; i < m; i++) { lo += (r() - lo) * k; d[i] += lo * hit * (1 - i / m) ** 3; } }
  const a = Math.max(1, attack * RATE); for (let i = 0; i < a && i < n; i++) d[i] *= i / a;
  return d;
}
// a plucked string: a burst goes round a loop as long as one wave and loses its brightness on the way
function string(f, secs, { fade = 3, bright = 0.5, pick = 0.13, soft = 6000, seed = 3, buzz = 0 }) {
  const n = Math.floor(secs * RATE), d = new Float32Array(n), period = RATE / f, r = dice(seed);
  // the filter in the loop delays by `lag` samples; the rest of the wave is whole samples and a fraction (an all-pass, so no dullness)
  const w = TAU / period, s = 0.5 * (1 - bright), lag = Math.atan2(s * Math.sin(w), 1 - s + s * Math.cos(w)) / w;
  const need = period - lag, whole = Math.floor(need - 0.3), frac = need - whole, ap = Math.sin((1 - frac) * w / 2) / Math.sin((1 + frac) * w / 2);
  const line = new Float32Array(whole), keep = Math.exp(-6.9 / (fade * f)), k = 1 - Math.exp(-TAU * soft / RATE);
  let lo = 0, mean = 0; for (let i = 0; i < whole; i++) { lo += (r() - lo) * k; line[i] = lo; mean += lo / whole; }
  const src = line.map((x) => x - mean), gap = Math.max(1, Math.round(pick * whole)); for (let i = 0; i < whole; i++) line[i] = src[i] - src[(i + whole - gap) % whole]; // plucked near one end
  let at = 0, last = 0, ax = 0, ay = 0;
  for (let i = 0; i < n; i++) {
    const x = line[at], low = (1 - s) * x + s * last; last = x;
    const y = ap * low + ax - ap * ay; ax = low; ay = y;
    line[at] = y * keep; at = (at + 1) % whole;
    d[i] = buzz ? x + buzz * Math.max(0, x - 0.12 * Math.exp(-i / RATE)) : x;
  }
  return d;
}
// resonances of a body: [Hz, sharpness, share]
function body(d, list, dry = 1) {
  const out = new Float32Array(d.length); for (let i = 0; i < d.length; i++) out[i] = d[i] * dry;
  for (const [f, q, a] of list) { const w = TAU * f / RATE, al = Math.sin(w) / (2 * q), b0 = al / (1 + al), a1 = -2 * Math.cos(w) / (1 + al), a2 = (1 - al) / (1 + al); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < d.length; i++) { const x = d[i], y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += a * y; } }
  return out;
}
function lowpass(d, f, times = 1) { const k = 1 - Math.exp(-TAU * f / RATE); while (times--) { let y = 0; for (let i = 0; i < d.length; i++) d[i] = y += (d[i] - y) * k; } return d; }
function highpass(d, f) { const k = 1 - Math.exp(-TAU * f / RATE); let y = 0; for (let i = 0; i < d.length; i++) { y += (d[i] - y) * k; d[i] -= y; } return d; }

function piano(f) {
  const list = [], stiff = 0.00022 * (f / 261) ** 1.1, len = 7 * (261 / f) ** 0.55, many = Math.min(26, Math.floor(9000 / f));
  for (let n = 1; n <= many; n++) {
    const a = Math.abs(Math.sin(n * Math.PI / 7.6)) * n ** -0.75 * Math.exp(-n * f / 3400), r = n * Math.sqrt(1 + stiff * n * n), t = len / (1 + 0.22 * (n - 1));
    list.push([r * 1.0003, a * 0.75, t * 0.32], [r * 0.9998, a * 0.42, t]); // two strings a hair apart: a quick fall, then a long quiet one
  }
  return ringing(Math.min(4.5, 1.2 + len * 0.45), f, list, { attack: 0.0015, hit: 0.35, hitHz: 1300 });
}
const pluckedLen = (f, s) => Math.min(4, s * (220 / f) ** 0.4);
const guitar = (f) => { const s = pluckedLen(f, 2.8); return body(string(f, s, { fade: s * 1.35, bright: 0.62, pick: 0.21, soft: 3800 }), [[104, 3, 0.9], [205, 4, 0.7], [390, 4, 0.35]], 0.8); };
const bassGuitar = (f) => { const s = pluckedLen(f, 2.2); return lowpass(string(f, s, { fade: s * 1.4, bright: 0.52, pick: 0.24, soft: 1500, seed: 11 }), 2400); };
function electric(f) {
  const s = 4, d = string(f, s, { fade: 9, bright: 0.72, pick: 0.17, soft: 5200, seed: 5 }); let top = 0; for (let i = 0; i < 4000; i++) top = Math.max(top, Math.abs(d[i]));
  highpass(d, 90); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(9 * d[i] / top + 0.25) - 0.245; // an amplifier turned up too far
  return lowpass(body(highpass(d, 60), [[2300, 1.2, 0.9], [420, 1.5, 0.3]], 0.9), 4300, 2); // and its loudspeaker
}
function sitar(f) {
  const s = pluckedLen(f, 3.2), d = string(f, s, { fade: s * 1.3, bright: 0.86, pick: 0.07, soft: 9000, buzz: 1.6 });
  for (const [r, a] of [[1.5, 0.05], [2, 0.07], [3, 0.04]]) { const e = string(f * r, s, { fade: 5, bright: 0.8, seed: 17 }); for (let i = 0; i < d.length; i++) d[i] += e[i] * a * Math.min(1, i / 9000); } // the strings underneath hum along
  return highpass(body(d, [[620, 2, 0.5], [1900, 2, 0.7]], 0.8), 120);
}
const byPitch = (f, s) => s * Math.min(1.5, (330 / f) ** 0.5);
const musicBox = (f) => ringing(byPitch(f, 2.6), f, [[1, 1, byPitch(f, 2.6)], [2.002, 0.18, 0.9], [3.01, 0.05, 0.5], [6.27, 0.2, 0.28], [9.8, 0.06, 0.1]], { attack: 0.0008, hit: 0.18, hitHz: 7000 });
// a steel pan: a bright splash, then the octave and the fifth above it swell up out of the note as the metal shares the stroke around
const steelDrum = (f) => {
  const s = byPitch(f, 1.7), d = ringing(s, f, [[1, 1, 1.5], [1.003, 0.3, 1.1], [4.02, 0.16, 0.4], [5.04, 0.12, 0.25], [6.13, 0.1, 0.18], [7.2, 0.06, 0.12]], { attack: 0.003, hit: 0.5, hitHz: 4500 });
  const slow = ringing(s, f, [[2.002, 1.15, 1.2], [2.013, 0.5, 0.9], [3.004, 0.6, 0.8], [3.02, 0.25, 0.6], [4.01, 0.25, 0.7]], { attack: 0.001 });
  for (let i = 0; i < d.length; i++) { const t = i / RATE; d[i] += slow[i] * (1 - Math.exp(-t / 0.03)) * (1 + 0.22 * Math.sin(TAU * 7.5 * t) * Math.exp(-t / 0.5)); }
  return d;
};
const timpani = (f) => ringing(2.4, f, [[1, 1, 2.2], [1.5, 0.62, 1.6], [1.98, 0.36, 1.2], [2.44, 0.2, 0.8], [0.62, 0.35, 0.25], [2.9, 0.1, 0.5], [3.6, 0.06, 0.3]], { attack: 0.002, hit: 1.1, hitHz: 500 });

// ---------------------------------------------------------------- live voices
const waves = new WeakMap();
function wave(c, name, partials) {
  let own = waves.get(c); if (!own) waves.set(c, own = {});
  if (!own[name]) { const re = new Float32Array(partials.length + 1), im = new Float32Array(partials.length + 1); partials.forEach((a, i) => { im[i + 1] = a; }); own[name] = c.createPeriodicWave(re, im); }
  return own[name];
}
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i + 1));
const WAVES = {
  trumpet: many(20, (n) => [0.55, 0.85, 1, 0.95, 0.8, 0.6, 0.45, 0.34][n - 1] ?? 0.34 * 0.78 ** (n - 8)),
  clarinet: many(17, (n) => (n % 2 ? [1, 0.68, 0.42, 0.22, 0.16, 0.1, 0.06, 0.04, 0.03][(n - 1) / 2] : 0.03 + 0.008 * n)),
  sax: many(20, (n) => [1, 0.78, 0.62, 0.5, 0.3, 0.26, 0.2, 0.16][n - 1] ?? 0.16 * 0.85 ** (n - 8)),
  voice: many(40, (n) => n ** -0.75),
  glass: [1, 0.05, 0.015, 0.03],
};
// One held note. env: rise, fall (seconds). wobble: vibrato in cents, how fast, and after how long. open: lowpass as [start, peak, held] times f.
// peaks: fixed resonances [Hz, sharpness, dB]; mouth: moving ones [[seconds, Hz], ...]. air: breath or bow noise [share, times f, sharpness].
function held(o, t, f, d, v, { w, rise = 0.03, fall = 0.05, wobble = 0, rate = 5.4, after = 0.18, open = null, peaks = [], mouth = null, air = null, scoop = 0, bend = null, second = 0, swell = 1, tremble = null }) {
  const c = o.context; rise = Math.min(rise, d * 0.4); const end = t + d + fall * 6, g = c.createGain(), made = [g], keep = (n) => (made.push(n), n);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + rise); if (swell !== 1 && d > 0.3) g.gain.linearRampToValueAtTime(v * swell, t + d * 0.6);
  g.gain.setValueAtTime(v * (swell !== 1 && d > 0.3 ? swell : 1), t + Math.max(rise, d * 0.6)); g.gain.setTargetAtTime(0, t + Math.max(rise, d - fall * 0.5), fall);
  g.connect(o); let into = g;
  if (mouth) { const sum = into; into = keep(c.createGain()); for (const [level, q, path] of mouth) { const b = keep(c.createBiquadFilter()), a = keep(c.createGain()); b.type = 'bandpass'; b.Q.value = q; a.gain.value = level; b.frequency.setValueAtTime(path[0][1], t); for (const [at, hz] of path.slice(1)) b.frequency.linearRampToValueAtTime(hz, t + at); into.connect(b); b.connect(a); a.connect(sum); } }
  for (const [hz, q, db] of peaks) { const b = keep(c.createBiquadFilter()); b.type = 'peaking'; b.frequency.value = hz; b.Q.value = q; b.gain.value = db; b.connect(into); into = b; }
  if (open) { const b = keep(c.createBiquadFilter()), hz = (k) => Math.min(16000, Math.max(open[3] || 300, k * f)); b.type = 'lowpass'; b.Q.value = 0.6; b.frequency.setValueAtTime(hz(open[0]), t); b.frequency.linearRampToValueAtTime(hz(open[1]), t + rise * 1.4); b.frequency.setTargetAtTime(hz(open[2]), t + rise * 1.4, 0.12); b.connect(into); into = b; }
  const pitched = [];
  for (const cents of second ? [-second, second] : [0]) { const s = c.createOscillator(); s.setPeriodicWave(wave(c, w, WAVES[w])); s.frequency.setValueAtTime(f * (bend ? bend[0][1] : 1), t); if (bend) for (const [at, k] of bend.slice(1)) s.frequency.exponentialRampToValueAtTime(f * k, t + at);
    if (scoop) { s.detune.setValueAtTime(cents - scoop, t); s.detune.linearRampToValueAtTime(cents, t + Math.min(0.07, d * 0.4)); } else s.detune.value = cents; s.connect(into); pitched.push(s); }
  const extra = [];
  if (wobble && d > after) { const l = c.createOscillator(), a = keep(c.createGain()); l.frequency.value = rate; a.gain.setValueAtTime(0, t); a.gain.setValueAtTime(0, t + after); a.gain.linearRampToValueAtTime(wobble, t + after + 0.25); l.connect(a); for (const s of pitched) a.connect(s.detune); extra.push(l); }
  if (tremble) { const l = c.createOscillator(), a = keep(c.createGain()); l.type = 'triangle'; l.frequency.value = tremble[0]; a.gain.value = v * tremble[1]; l.connect(a); a.connect(g.gain); extra.push(l); }
  for (const s of [...pitched, ...extra]) { s.start(t); s.stop(end); }
  pitched[0].onended = () => { pitched[0].onended = null; for (const n of made) n.disconnect(); };
  if (air) { const [share, k, q, long] = air; noise(o, t, { dur: long ? d : Math.min(d, 0.09), vol: v * share, type: 'bandpass', f: Math.min(9000, f * k), q, attack: 0.012 }); }
}
// where the mouth is for each vowel
const VOWELS = { a: [760, 1250, 2600], e: [480, 1900, 2550], i: [300, 2250, 3000], o: [470, 860, 2450], u: [330, 750, 2300] };
const say = (vowel) => VOWELS[vowel].map((hz, i) => [[1, 0.62, 0.3][i], [5, 8, 9][i], [[0, hz]]]);
export const VOICES = {
  // the obvious ones
  piano: taken('piano', piano, { damp: 0.07 }),
  guitar: taken('guitar', guitar, { damp: 0.12 }),
  electric_guitar: taken('electric_guitar', electric, { damp: 0.03 }),
  electric_bass: taken('electric_bass', bassGuitar, { damp: 0.05 }),
  violin: recorded('violin', { damp: 0.07, each: 3 }),
  trumpet: (o, t, f, d, v) => held(o, t, f, d, v, { w: 'trumpet', rise: 0.028, fall: 0.04, wobble: 9, rate: 5.3, after: 0.3, scoop: 45, open: [1.5, 10, 6.5, 900], peaks: [[1250, 1.2, 5]], swell: 1.08 }),
  clarinet: (o, t, f, d, v) => held(o, t, f, d, v, { w: 'clarinet', rise: 0.035, fall: 0.045, wobble: 4, after: 0.4, open: [2, 10, 9, 900], peaks: [[1500, 1.5, 3]], air: [0.08, 6, 1] }),
  sax: (o, t, f, d, v) => held(o, t, f, d, v, { w: 'sax', rise: 0.03, fall: 0.05, wobble: 20, rate: 5, after: 0.22, scoop: 70, open: [2, 12, 8, 1200], peaks: [[620, 2, 6], [1450, 2.5, 5], [3100, 3, 4]], air: [0.22, 4, 0.8, true] }),
  music_box: taken('music_box', musicBox, { ring: true }),
  kalimba: recorded('kalimba', { ring: true, each: 2 }),
  steel_drum: taken('steel_drum', steelDrum, { ring: true }),
  timpani: taken('timpani', timpani, { ring: true }),
  sitar: taken('sitar', sitar, { damp: 0.3 }),
  // those that were formulas once (their old ids, so that old songs play them)
  flute: recorded('flute', { damp: 0.05, each: 3 }),
  ney: recorded('ney', { damp: 0.05, each: 3 }),
  ocarina: recorded('ocarina', { damp: 0.05, each: 3 }),
  whistle: recorded('whistle', { damp: 0.05, each: 3, up: 1 }),
  brass: recorded('brass', { damp: 0.05, each: 3 }),
  tuba: recorded('tuba', { damp: 0.05, each: 3 }),
  accordion: recorded('accordion', { damp: 0.05, each: 3 }),
  organ: recorded('organ', { damp: 0.05, each: 3 }),
  calliope: recorded('calliope', { damp: 0.05, each: 3 }),
  choir: recorded('choir', { damp: 0.11, each: 3 }),
  strings: recorded('strings', { damp: 0.12, each: 3 }),
  harpsi: recorded('harpsi', { damp: 0.06, each: 3 }),
  epiano: recorded('epiano', { damp: 0.08, each: 3 }),
  pizz: recorded('pizz', { ring: true, each: 3 }),
  harp: recorded('harp', { damp: 0.35, each: 3 }),
  lute: recorded('lute', { damp: 0.12, each: 3 }),
  twang: recorded('twang', { damp: 0.12, each: 3 }),
  koto: recorded('koto', { damp: 0.25, each: 3 }),
  oud: recorded('oud', { damp: 0.12, each: 3 }),
  upright: recorded('upright', { damp: 0.09, each: 3 }),
  marimba: recorded('marimba', { ring: true, each: 2 }),
  vibes: recorded('vibes', { ring: true, each: 2 }),
  bell: recorded('bell', { damp: 0.5, up: 1, each: 2 }),
  celesta: recorded('celesta', { ring: true, each: 2 }),
  // the odd ones
  wine_glasses: (o, t, f, d, v) => { held(o, t, f, d, v, { w: 'glass', rise: 0.14, fall: 0.2, wobble: 6, rate: 4.2, after: 0.1, tremble: [3.1, 0.2], air: [0.05, 7, 2, true] }); tone(o, t, { type: 'sine', f: f * 2.32, dur: Math.max(0.3, d), vol: v * 0.05, attack: Math.min(0.2, d * 0.4) }); },
  jaw_harp: (o, t, f, d, v) => { const n = Math.max(0.35, Math.min(d, 0.9)); held(o, t, f, n * 0.55, v, { w: 'voice', rise: 0.003, fall: n * 0.22, mouth: [[1, 9, [[0, 700], [n * 0.18, 2300], [n * 0.6, 850], [n, 1500]]], [0.35, 3, [[0, f * 1.2]]]] }); },
  kazoo: recorded('kazoo', { damp: 0.02, each: 5 }),
  robot: (o, t, f, d, v) => { const semi = Math.round(12 * Math.log2(f / 261.63)), vowel = 'aeiou'[(((semi * 3) % 5) + 5) % 5]; noise(o, t, { dur: 0.03, vol: v * 0.5, type: 'bandpass', f: 1800, q: 1 }); held(o, t, f, d, v, { w: 'voice', rise: 0.012, fall: 0.018, mouth: say(vowel), tremble: [Math.min(90, f / 4), 0.18] }); },
  cat: recorded('cat', { ring: true, up: 1, each: 8 }),
  rubber_duck: recorded('rubber_duck', { damp: 0.012, up: 1, each: 6 }),
};

// ---------------------------------------------------------------- drum kits. Eight sounds each, in the order of the tin drums, so a beat still works on another kit.
const hiss = (secs, fade, seed = 9) => { const r = dice(seed), n = Math.floor(secs * RATE), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r() * Math.exp(-6.9 * i / (fade * RATE)); return d; };
const add = (d, e, a = 1, at = 0) => { const s = Math.floor(at * RATE); for (let i = 0; i < e.length && i + s < d.length; i++) d[i + s] += e[i] * a; return d; };
const sweep = (secs, from, to, quick, fade) => { const n = Math.floor(secs * RATE), d = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const s = i / RATE; p += TAU * (to + (from - to) * Math.exp(-s / quick)) / RATE; d[i] = Math.sin(p) * Math.exp(-6.9 * s / fade); } return d; };
const metal = (secs, fade, list) => { const n = Math.floor(secs * RATE), d = new Float32Array(n); for (const f of list) for (let i = 0; i < n; i++) d[i] += (i * f / RATE) % 1 < 0.5 ? 1 : -1; for (let i = 0; i < n; i++) d[i] *= Math.exp(-6.9 * i / (fade * RATE)); return d; };
const EIGHT08 = [2050, 3042, 3692, 5221, 5400, 8007];
const scrape = (count, gap, hz, seed) => { const d = new Float32Array(Math.floor((count * gap + 0.05) * RATE)); for (let i = 0; i < count; i++) add(d, body(hiss(0.02, 0.014, seed + i), [[hz * (1 + i * 0.03), 4, 1]], 0.1), 0.6 + 0.4 * i / count, i * gap); return d; };
const lid = () => { const r = dice(23); return ringing(1.7, 1, many(34, (n) => [320 + 5200 * (n / 34) ** 1.5 + 90 * r(), 0.5 + 0.4 * r(), 0.5 + 1.1 * (1 - n / 34)]), { hit: 1.5, hitHz: 4000 }); };
export const KITS = {
  club_drums: { name: 'Club drums', drums: [
    ['Boom', 1.56, () => add(sweep(0.75, 190, 47, 0.028, 0.7), hiss(0.01, 0.006), 0.25)],
    ['Snap', 1.87, () => add(add(highpass(hiss(0.24, 0.2), 1500), sweep(0.16, 330, 185, 0.02, 0.13), 0.9), highpass(hiss(0.012, 0.01, 4), 4000), 0.7)],
    ['Hat', 1.31, () => highpass(highpass(metal(0.09, 0.06, EIGHT08), 7000), 7000)], ['Low tom', 1.36, () => sweep(0.45, 150, 82, 0.05, 0.42)],
    ['Clap', 1.86, () => { const d = new Float32Array(RATE * 0.3); for (const [at, a] of [[0, 0.8], [0.011, 0.7], [0.023, 0.8]]) add(d, hiss(0.012, 0.02, 5 + at * 1000), a, at); add(d, hiss(0.25, 0.2, 8), 0.9, 0.034); return body(d, [[1150, 1.6, 1], [2300, 2, 0.4]], 0.08); }],
    ['Open hat', 0.8, () => highpass(highpass(metal(0.42, 0.4, EIGHT08), 7000), 6000)], ['Cowbell', 0.99, () => body(metal(0.4, 0.3, [540, 800]), [[810, 2.5, 1], [2600, 2, 0.4]], 0.08)],
    ['Crash', 0.8, () => highpass(add(metal(1.5, 1.3, EIGHT08.map((f) => f * 1.31)), hiss(1.5, 1.2), 2.2), 4500)]] },
  hand_drums: { name: 'Hand drums', drums: [
    ['Low conga', 1.78, () => ringing(0.6, 172, [[1, 1, 0.5], [1.59, 0.35, 0.2], [2.14, 0.22, 0.14], [2.9, 0.1, 0.08]], { hit: 0.7, hitHz: 1400 })], ['Conga slap', 2.11, () => add(ringing(0.3, 268, [[1, 0.8, 0.22], [1.6, 0.6, 0.12], [2.3, 0.5, 0.08], [3.6, 0.3, 0.05]], { hit: 1.5, hitHz: 5000 }), highpass(hiss(0.05, 0.03), 1500), 0.5)],
    ['Shaker', 0.57, () => { const d = highpass(hiss(0.11, 0.12), 4500); for (let i = 0; i < d.length; i++) d[i] *= Math.min(1, i / (0.028 * RATE)); return d; }], ['Djembe', 1.8, () => add(sweep(0.5, 130, 78, 0.02, 0.42), ringing(0.2, 310, [[1, 0.25, 0.1], [1.7, 0.15, 0.06]], { hit: 0.6, hitHz: 1200 }))],
    ['Bongo', 2.01, () => ringing(0.3, 392, [[1, 1, 0.2], [1.6, 0.4, 0.1], [2.2, 0.25, 0.07]], { hit: 0.8, hitHz: 3000 })],
    ['Tambourine', 0.77, () => { const d = new Float32Array(RATE * 0.36), one = ringing(0.3, 1, [[6100, 1, 0.24], [7350, 0.9, 0.2], [8900, 0.8, 0.16], [10400, 0.6, 0.12], [5230, 0.4, 0.2]], { hit: 1, hitHz: 9000 }); for (const [at, a] of [[0, 1], [0.017, 0.5], [0.041, 0.35]]) add(d, one, a, at); return d; }],
    ['Claves', 1, () => ringing(0.12, 2480, [[1, 1, 0.09], [2.7, 0.12, 0.03]], { hit: 0.2, hitHz: 5000 })], ['Guiro', 1.02, () => scrape(13, 0.0125, 2500, 40)]] },
  kitchen_drums: { name: 'Pots and pans', drums: [
    ['Stockpot', 2.28, () => add(ringing(0.6, 98, [[1, 1, 0.45], [2.31, 0.35, 0.3], [3.9, 0.22, 0.35], [6.2, 0.1, 0.25]], { hit: 0.8, hitHz: 800 }), sweep(0.2, 170, 90, 0.02, 0.2), 0.7)], ['Frying pan', 1.73, () => ringing(0.8, 415, [[1, 0.8, 0.5], [2.67, 0.7, 0.35], [4.9, 0.6, 0.25], [7.3, 0.4, 0.16], [1.52, 0.3, 0.3]], { hit: 1.3, hitHz: 5000 })],
    ['Spoons', 1.81, () => { const d = new Float32Array(RATE * 0.09), one = ringing(0.05, 3150, [[1, 1, 0.03], [1.83, 0.7, 0.02], [2.6, 0.4, 0.015]], { hit: 0.8, hitHz: 9000 }); add(d, one); return add(d, one, 0.55, 0.024); }], ['Jar pop', 1.01, () => { const n = Math.floor(0.12 * RATE), d = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const s = i / n; p += TAU * (260 + 620 * s ** 1.6) / RATE; d[i] = Math.sin(p) * Math.min(1, s * 14) * (1 - s) ** 1.5; } return add(d, hiss(0.01, 0.008), 0.3); }],
    ['Plate', 1.56, () => ringing(0.3, 1480, [[1, 1, 0.16], [2.42, 0.7, 0.12], [3.71, 0.45, 0.08], [5.3, 0.2, 0.05]], { hit: 0.7, hitHz: 7000 })], ['Grater', 1.15, () => scrape(9, 0.02, 4200, 60)],
    ['Glass', 0.63, () => ringing(0.9, 2090, [[1, 1, 0.75], [2.32, 0.45, 0.5], [4.25, 0.25, 0.25]], { hit: 0.3, hitHz: 9000 })], ['Pot lid', 0.9, lid]] },
};
// (out, time, which of the eight, volume)
export const hitKit = (kit) => {
  const { drums } = KITS[kit];
  return (o, t, k, v) => { const c = o.context, s = c.createBufferSource(), g = c.createGain(); s.buffer = bufferFor(c, kit + k, drums[k][2]); g.gain.value = v * drums[k][1]; s.connect(g); g.connect(o); s.onended = () => { s.onended = null; g.disconnect(); }; s.start(t); };
};
export const prepareKit = (c, kit, k) => bufferFor(c, kit + k, KITS[kit].drums[k][2]);
