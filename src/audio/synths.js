// The Music Room's synthesisers: machines, not copies of an instrument, so they run live from oscillators and filters.
// Each has one idea of its own, and its shape, movement and brightness follow from that. A voice is (out, time, frequency, seconds, volume).
// At most six oscillators a note. Waves, curves and step patterns are made once for each sound device.
import { noise } from './core.js';

const TAU = Math.PI * 2, FRAME = 1 / 60; // the old game machines changed their sound sixty times a second
// ---------------------------------------------------------------- shared things
const shelves = new WeakMap();
const kept = (c, name, make) => { let own = shelves.get(c); if (!own) shelves.set(c, own = new Map()); if (!own.has(name)) own.set(name, make(c)); return own.get(name); };
const partials = (many, fn) => (c) => { const re = new Float32Array(many + 1), im = new Float32Array(many + 1); for (let n = 1; n <= many; n++) [re[n], im[n]] = fn(n); return c.createPeriodicWave(re, im); };
// a wave that starts part of the way round, so that several together do not all start with the same jolt
const turned = (share, by) => (n) => [share(n) * Math.sin(TAU * n * by), share(n) * Math.cos(TAU * n * by)];
const pulse = (duty) => partials(128, (n) => [Math.sin(Math.PI * n * duty) / n, 0]);
const WAVES = {
  saw0: partials(200, turned((n) => 1 / n, 0)), saw1: partials(200, turned((n) => 1 / n, 0.37)), saw2: partials(200, turned((n) => 1 / n, 0.71)), saw3: partials(200, turned((n) => 1 / n, 0.18)), saw4: partials(200, turned((n) => 1 / n, 0.55)),
  pulse12: pulse(0.125), pulse25: pulse(0.25), pulse50: pulse(0.5),
  warm0: partials(6, turned((n) => [1, 0.3, 0.16, 0.05, 0.03, 0.01][n - 1], 0)), warm1: partials(6, turned((n) => [1, 0.3, 0.16, 0.05, 0.03, 0.01][n - 1], 0.4)), warm2: partials(6, turned((n) => [1, 0.3, 0.16, 0.05, 0.03, 0.01][n - 1], 0.73)),
  velvet: partials(8, (n) => [0, [1, 0.5, 0.3, 0.17, 0.1, 0.055, 0.03, 0.015][n - 1]]),
  // a string over a flat bridge: a firm bottom, and overtones that hardly fade
  tanpura: partials(48, (n) => [0, n === 1 ? 1 : 0.42 * n ** -0.45 * (n > 30 ? (48 - n) / 18 : 1)]),
  // the NES triangle: sixteen levels, thirty-two steps, and the fizz of the stairs
  stairs: partials(200, (n) => { let a = 0, b = 0; for (let i = 0; i < 32; i++) { const y = (i < 16 ? 15 - i : i - 16) / 7.5 - 1; a += y * Math.cos(TAU * n * i / 32); b += y * Math.sin(TAU * n * i / 32); } const hold = Math.sin(Math.PI * n / 32) / (Math.PI * n / 32) / 16; return [a * hold, b * hold]; }),
};
const CURVES = { amp: (x) => Math.tanh(5 * x + 0.35) - Math.tanh(0.35), growl: (x) => Math.tanh(2.6 * x) };
const curve = (c, name) => kept(c, 'curve ' + name, () => Float32Array.from({ length: 2049 }, (_, i) => CURVES[name](i / 1024 - 1)));
// steps that repeat, one number for so many frames, to drive a pitch or a level as an old sound chip did
// soft: seconds that each step takes to blend into the next, so that it does not click
const steps = (c, name, list, frames, soft = 0) => kept(c, 'steps ' + name, () => {
  const n = Math.round(c.sampleRate * FRAME * frames), b = c.createBuffer(1, n * list.length, c.sampleRate), d = b.getChannelData(0);
  list.forEach((x, i) => { const was = list[(i || list.length) - 1], m = Math.round(soft * c.sampleRate); d.fill(x, i * n, i * n + n); for (let k = 0; k < m; k++) d[i * n + k] = was + (x - was) * (0.5 - 0.5 * Math.cos(Math.PI * k / m)); }); return b;
});

// ---------------------------------------------------------------- one note
// Everything a note is made of. go() starts it, stops it at its end, and takes it apart afterwards.
function note(out, t, end) {
  const c = out.context, made = [], sources = [];
  const keep = (n) => { made.push(n); return n; };
  return {
    c, keep,
    gain(to, level = 1) { const g = keep(c.createGain()); g.gain.value = level; g.connect(to); return g; },
    filter(to, type, hz, q = 0, db = 0) { const b = keep(c.createBiquadFilter()); b.type = type; b.frequency.value = Math.max(20, Math.min(18000, hz)); b.Q.value = q; b.gain.value = db; b.connect(to); return b; },
    drive(to, name) { const s = keep(c.createWaveShaper()); s.curve = curve(c, name); s.oversample = '2x'; s.connect(to); return s; },
    osc(to, wave, hz, level = 1, cents = 0, late = 0) {
      const s = keep(c.createOscillator()); if (WAVES[wave]) s.setPeriodicWave(kept(c, wave, WAVES[wave])); else s.type = wave;
      s.frequency.value = Math.min(20000, hz); s.detune.value = cents; sources.push([s, late]);
      if (level === 1) s.connect(to); else s.connect(this.gain(to, level)); return s;
    },
    // a slow wave that moves something: how fast, how far
    sway(param, hz, far, wave = 'sine') { const g = keep(c.createGain()); g.gain.value = far; g.connect(param); this.osc(g, wave, hz); return g; },
    stepped(param, name, list, frames, far = 1, soft = 0) { const s = keep(c.createBufferSource()), g = keep(c.createGain()); s.buffer = steps(c, name, list, frames, soft); s.loop = true; g.gain.value = far; s.connect(g); g.connect(param); sources.push([s, 0]); return g; },
    go() {
      for (const [s, late] of sources) { s.start(t + late); s.stop(end); }
      const last = sources[0][0]; last.onended = () => { last.onended = null; for (const n of made) n.disconnect(); };
    },
  };
}
// How loud over time: up, down to what is kept, held, and away. Each part eases into the next, so nothing clicks.
function shape(p, t, d, v, { rise = 0.006, keep = 1, sink = 0.2, fall = 0.03, bloom = 0 }) {
  rise = Math.min(rise, d * 0.4); p.setValueAtTime(0, t);
  if (bloom && d > 0.3) { const slow = Math.min(bloom, d * 0.45); p.linearRampToValueAtTime(v * 0.4, t + 0.03); p.linearRampToValueAtTime(v, t + slow); rise = slow; } // a pad is heard at once and then opens
  else p.linearRampToValueAtTime(v, t + rise);
  if (keep !== 1) p.setTargetAtTime(v * keep, t + rise, sink);
  p.setTargetAtTime(0, t + Math.max(rise, d), fall);
}
const TAIL = 7.5; // so many times `fall` until a note is gone
const top = (hz) => Math.min(17000, hz);

// where a singing lead came from: it slides from its last note when the two touch
const sung = new WeakMap();
function cameFrom(out, t, f, d) {
  const was = sung.get(out), touch = was && t > was.t + 0.03 && t < was.end + 0.07;
  if (!was || t > was.t + 0.03 || t < was.t - 0.03) sung.set(out, { t, f, end: t + d });
  return touch && was.f !== f ? Math.max(f / 2, Math.min(f * 2, was.f)) : f * 0.944; // else it leans in from a semitone below
}

export const SYNTHS = {
  // ---- leads
  // several saws a hair apart, as one big smooth buzz: the lead of a dance tune
  saw_lead(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.05 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.173, { rise: 0.005, keep: 0.86, sink: 0.12, fall: 0.05 });
    const soft = n.filter(g, 'lowpass', Math.min(9000, 2600 + f * 6), 0), low = n.filter(soft, 'highpass', f * 0.8, 0);
    [[0, 1.2], [-13, 0.32], [14, 0.3], [-6, 0.34], [7, 0.34]].forEach(([cents, a], i) => n.osc(low, 'saw' + i, f, a, cents)); n.go();
  },
  // slides from note to note, then sings with a vibrato that grows
  square_lead(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.045 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.131, { rise: 0.012, keep: 0.9, sink: 0.3, fall: 0.045 });
    const nose = n.filter(g, 'peaking', Math.max(900, f * 3), 1.6, 9), lp = n.filter(nose, 'lowpass', f * 5, 3), from = cameFrom(o, t, f, d), slide = Math.min(0.075, d * 0.35);
    const main = n.osc(lp, 'pulse50', f), over = n.osc(lp, 'pulse25', f * 2, 0.16);
    for (const [s, k] of [[main, 1], [over, 2]]) { s.frequency.setValueAtTime(from * k, t); s.frequency.exponentialRampToValueAtTime(f * k, t + slide); }
    if (d > 0.25) { const a = n.sway(main.detune, 5.6, 0); a.connect(over.detune); a.gain.setValueAtTime(0, t + 0.16); a.gain.linearRampToValueAtTime(24, t + 0.6); }
    n.go();
  },
  // hollow and short: a knock on an empty box, only odd overtones
  square(o, t, f, d, v) {
    const len = Math.min(d, 0.3), n = note(o, t, t + len + 0.035 * TAIL), g = n.gain(o, 0); shape(g.gain, t, len, v * 0.0923, { rise: 0.002, keep: 0.5, sink: 0.1, fall: 0.035 });
    n.osc(n.filter(g, 'lowpass', f * 9, 0), 'pulse50', f); n.go();
  },
  // a funk stab: the filter opens like a mouth, "wow", and half closes again
  synth(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.03 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.146, { rise: 0.003, keep: 0.42, sink: 0.13, fall: 0.03 });
    const a = n.filter(g, 'lowpass', f * 2, 10), b = n.filter(a, 'lowpass', f * 2, 2), wide = Math.min(0.055, d * 0.4);
    for (const x of [a, b]) { x.frequency.setValueAtTime(top(f * 1.6), t); x.frequency.exponentialRampToValueAtTime(top(f * 11), t + wide); x.frequency.setTargetAtTime(top(f * 1.8), t + wide, 0.075); }
    n.osc(b, 'saw0', f, 1); n.osc(b, 'pulse25', f, 0.35, 7); n.osc(b, 'saw2', f * 2, 0.15); n.go();
  },
  // a drop of water: all its brightness at the first moment, shut at once, and a small round ring
  pluck(o, t, f, d, v) {
    const len = Math.min(0.45, 0.16 + d * 0.3), n = note(o, t, t + len + 0.06 * TAIL), g = n.gain(o, 0); shape(g.gain, t, len, v * 0.175, { rise: 0.0015, keep: 0.05, sink: 0.11, fall: 0.06 });
    const a = n.filter(g, 'lowpass', f, 11), b = n.filter(a, 'lowpass', f, 0);
    for (const x of [a, b]) { x.frequency.setValueAtTime(top(Math.max(5000, f * 18)), t); x.frequency.setTargetAtTime(top(f * 1.5), t + 0.002, 0.038); }
    n.osc(b, 'saw0', f, 1); n.osc(b, 'saw1', f, 0.35, 8); n.go();
  },
  // an old games machine as one remembers it: one clean, thin pulse that says its note plainly, and shivers a little when it is held
  chip(o, t, f, d, v) {
    const len = Math.max(0.05, d * 0.92), n = note(o, t, t + len + 0.012 * TAIL), g = n.gain(o, 0); shape(g.gain, t, len, v * 0.17, { rise: 0.002, keep: 0.72, sink: 0.16, fall: 0.012 });
    const s = n.osc(n.filter(g, 'lowpass', Math.min(9000, 3500 + f * 5), 0), 'pulse25', f);
    if (d > 0.3) { const a = n.sway(s.detune, 6, 0); a.gain.setValueAtTime(0, t + 0.2); a.gain.linearRampToValueAtTime(14, t + 0.4); } n.go();
  },
  // root, fifth and octave struck across the strings into an amplifier turned up too far
  power(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.03 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.132, { rise: 0.003, keep: 0.8, sink: 0.5, fall: 0.03 });
    const cab = n.filter(n.filter(n.filter(g, 'lowpass', 4600, 2), 'lowpass', 5200, 0), 'peaking', 2300, 1.1, 5), low = n.filter(cab, 'highpass', f * 0.7, 0), amp = n.drive(low, 'amp');
    const strings = n.gain(amp, 1); strings.gain.setValueAtTime(1, t); strings.gain.setTargetAtTime(0.3, t + 0.02, 1.1); // the strings die away, the amplifier hardly lets it show
    n.osc(strings, 'saw0', f, 0.55); n.osc(strings, 'saw1', f, 0.16, 6); n.osc(strings, 'saw2', f * 1.5, 0.2, 0, 0.005); n.osc(strings, 'saw3', f * 2, 0.09, 2, 0.01); n.go();
    if (v > 0) noise(o, t, { dur: 0.03, vol: v * 0.0315, type: 'bandpass', f: 2600, q: 1, attack: 0.002 }); // the pick
  },

  // ---- pads
  // three round voices drifting apart and together: warm, and never sharp
  pad(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.053 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.875, { rise: 0.04, bloom: 0.4, fall: 0.053 });
    n.osc(g, 'warm0', f, 0.7); const a = n.osc(g, 'warm1', f, 0.17, -9), b = n.osc(g, 'warm2', f, 0.16, 10);
    n.sway(a.detune, 0.61, 5); n.sway(b.detune, 0.83, 5); n.go();
  },
  // a cave: an octave underneath, and a low light that moves about
  dark_pad(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.053 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.262, { rise: 0.04, bloom: 0.6, fall: 0.053 });
    const lp = n.filter(g, 'lowpass', 520, 11), b = n.filter(lp, 'lowpass', f * 3.2, 0); lp.frequency.setValueAtTime(260 + f * 0.7, t); lp.frequency.linearRampToValueAtTime(420 + f * 1.3, t + 1.2); n.sway(lp.detune, 0.43, 900);
    n.osc(b, 'saw0', f, 0.8); n.osc(b, 'saw1', f, 0.21, -10); n.osc(b, 'saw2', f, 0.2, 12); n.osc(b, 'pulse50', f / 2, 0.42); n.go();
  },
  // a string machine through a phaser: gaps that travel up and down the overtones
  synth_pad(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.045 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.221, { rise: 0.015, keep: 0.85, sink: 0.4, fall: 0.045 });
    const lp = n.filter(g, 'lowpass', 3800, 0), dry = n.gain(lp, 0.7); let into = n.gain(lp, 0.7);
    const move = n.keep(n.c.createGain()); move.gain.value = 1200; n.osc(move, 'sine', 0.37);
    for (const k of [1, 1.7, 3.3, 6]) { into = n.filter(into, 'allpass', k * (600 + f * 1.8), 0.9); move.connect(into.detune); }
    const all = n.gain(dry, 1); all.connect(into); // one way straight, one way round
    n.osc(all, 'saw0', f, 0.7); n.osc(all, 'saw1', f, 0.22, -8); n.osc(all, 'saw3', f, 0.2, 11); n.osc(all, 'saw2', f * 2, 0.28, 3); n.go();
  },
  // the big stadium keyboard: the brightness swells in after the note, as lips do on a horn
  brass_pad(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.05 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.191, { rise: 0.03, keep: 0.82, sink: 0.35, fall: 0.05 });
    const a = n.filter(g, 'lowpass', f, 4), b = n.filter(a, 'lowpass', f, 0), open = Math.min(0.13, d * 0.5);
    for (const x of [a, b]) { x.frequency.setValueAtTime(f * 1.2, t); x.frequency.linearRampToValueAtTime(top(f * 8), t + open); x.frequency.setTargetAtTime(top(f * 3.4), t + open, 0.3); x.frequency.setTargetAtTime(f, t + Math.max(open, d), 0.06); }
    for (const [i, cents] of [[0, 0], [1, -9], [2, 11]]) { const s = n.osc(b, 'saw' + i, f, i ? 0.27 : 1); s.detune.setValueAtTime(cents - 40, t); s.detune.linearRampToValueAtTime(cents, t + Math.min(0.08, d * 0.4)); }
    n.go();
  },
  // one channel pretending to be three: note, octave and the fifth above it in turn, over a steady soft root. Each voice of the run opens and closes gently
  chip_pad(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.05 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.12, { rise: 0.02, keep: 0.85, sink: 0.4, fall: 0.05 });
    const lp = n.filter(g, 'lowpass', Math.min(7000, 2200 + f * 4), 0);
    [[1, [1, 0, 0, 0]], [2, [0, 1, 0, 1]], [3, [0, 0, 1, 0]]].forEach(([k, on]) => { const gate = n.gain(lp, 0); n.osc(gate, 'pulse25', f * k, [0.75, 0.6, 0.5][k - 1]); n.stepped(gate.gain, 'soft' + k, on, 3, 1, 0.006); });
    n.osc(lp, 'pulse50', f, 0.55); n.go();
  },
  // the string drone of an Indian concert: root and fifth, and a bright point that climbs through the overtones
  drone(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.053 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.478, { rise: 0.03, bloom: 0.2, fall: 0.053 });
    const lp = n.filter(g, 'lowpass', f * 14, 0), b = n.filter(lp, 'peaking', f * 5, 7, 17), a = n.filter(b, 'highshelf', f * 2.5, 0, -9);
    b.frequency.setValueAtTime(top(f * 9), t); for (let at = 0, k = 0; at < d + 0.4; at += 0.9, k++) { b.frequency.exponentialRampToValueAtTime(top(f * [3, 11][k % 2]), t + at + 0.9); }
    n.osc(a, 'tanpura', f, 0.7, -1.5); n.osc(a, 'tanpura', f, 0.4, 2.5); n.osc(a, 'tanpura', f * 1.5, 0.22); n.go();
  },
  // ---- basses
  // smooth and deep, with just enough overtones that small loudspeakers, which cannot play the deep part, still let the ear hear the note
  sub(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.04 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.7, { rise: 0.01, keep: 0.8, sink: 0.35, fall: 0.04 });
    n.osc(g, 'velvet', f); n.go();
  },
  // a round pluck that closes softly and keeps ringing while it is held
  pluck_bass(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.045 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.523, { rise: 0.003, keep: 0.12, sink: 0.38, fall: 0.045 });
    const lp = n.filter(g, 'lowpass', f, 5); lp.frequency.setValueAtTime(top(f * 12), t); lp.frequency.setTargetAtTime(top(f * 2), t + 0.004, 0.07);
    n.osc(lp, 'triangle', f, 0.8); n.osc(lp, 'saw1', f, 0.6, 5); n.go();
  },
  // a hand on the string: a thump and nothing after
  pizz_bass(o, t, f, d, v) {
    const n = note(o, t, t + 0.4), g = n.gain(o, 0); shape(g.gain, t, 0.05, v * 0.469, { rise: 0.002, fall: 0.042 });
    const s = n.osc(n.filter(g, 'lowpass', f * 3, 0), 'triangle', f); s.frequency.setValueAtTime(f * 2.4, t); s.frequency.exponentialRampToValueAtTime(f, t + 0.028); n.go();
    if (v > 0) noise(o, t, { dur: 0.035, vol: v * 0.196, type: 'lowpass', f: 900, attack: 0.002 });
  },
  // three saws grinding against each other, a filter that bites, and an overdriven growl
  saw_bass(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.022 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.256, { rise: 0.003, keep: 0.8, sink: 0.2, fall: 0.022 });
    const amp = n.drive(g, 'growl'), lp = n.filter(amp, 'lowpass', f, 11); lp.frequency.setValueAtTime(top(f * 16), t); lp.frequency.setTargetAtTime(top(f * 5), t + 0.005, 0.06); n.sway(lp.detune, 11, 430, 'triangle');
    n.osc(lp, 'saw0', f, 0.5); n.osc(lp, 'saw1', f, 0.25, -12); n.osc(lp, 'saw3', f, 0.25, 12); n.go();
  },
  // the games machine's triangle with its stairs worn smooth: round, plain, either on or off, and a thin edge so that its notes can be told apart
  chip_bass(o, t, f, d, v) {
    const len = Math.max(0.05, d * 0.88), n = note(o, t, t + len + 0.012 * TAIL), g = n.gain(o, 0); shape(g.gain, t, len, v * 0.3, { rise: 0.002, keep: 0.8, sink: 0.25, fall: 0.012 });
    n.osc(g, 'triangle', f, 0.7); n.osc(n.filter(g, 'lowpass', 3500, 0), 'stairs', f, 0.45); n.osc(n.filter(g, 'lowpass', 2200, 0), 'pulse25', f, 0.3); n.go();
  },

  // ---- the plain old ones. Until December 2026 most of this list was a version of one of these four; each is kept once, under a name that says what it is
  // a bare whistle of a tone with a slow, narrow vibrato: once the flute, ocarina, reed flute and theremin
  pure_tone(o, t, f, d, v) {
    const n = note(o, t, t + d + 0.04 * TAIL), g = n.gain(o, 0); shape(g.gain, t, d, v * 0.6, { rise: 0.03, fall: 0.04 });
    const s = n.osc(g, 'sine', f); if (d > 0.2) { const a = n.sway(s.detune, 5.2, 0); a.gain.setValueAtTime(0, t + 0.08); a.gain.linearRampToValueAtTime(17, t + 0.25); } n.go();
  },
  // a soft round thump on a triangle wave: once five of the basses
  plain_bass(o, t, f, d, v) {
    const len = Math.min(0.5, d * 1.05), n = note(o, t, t + len + 0.05 * TAIL), g = n.gain(o, 0); shape(g.gain, t, len, v * 0.5, { rise: 0.003, keep: 0.05, sink: 0.17, fall: 0.05 });
    n.osc(g, 'triangle', f, 0.8); n.osc(g, 'velvet', f, 0.25); n.go();
  },
  // a toy glockenspiel of pure tones: once the bell, celesta, vibraphone and electric piano
  toy_chime(o, t, f, d, v) {
    const len = Math.max(0.5, Math.min(2, d * 1.4)), n = note(o, t, t + len + 0.09 * TAIL), g = n.gain(o, 0); shape(g.gain, t, len, v * 0.6, { rise: 0.002, keep: 0.03, sink: len * 0.32, fall: 0.09 });
    n.osc(g, 'sine', f); const tip = n.gain(g, 0.2); tip.gain.setValueAtTime(0.2, t); tip.gain.setTargetAtTime(0, t + 0.004, 0.035); n.osc(tip, 'sine', f * 4); n.go();
  },
  // a short, soft bip: once the lute, marimba and plucked strings
  toy_pluck(o, t, f, d, v) {
    const n = note(o, t, t + 0.55), g = n.gain(o, 0); shape(g.gain, t, 0.24, v * 0.6, { rise: 0.002, keep: 0.05, sink: 0.075, fall: 0.03 });
    n.osc(g, 'triangle', f); const tip = n.gain(g, 0.25); tip.gain.setValueAtTime(0.25, t); tip.gain.setTargetAtTime(0, t + 0.002, 0.02); n.osc(n.filter(tip, 'lowpass', 2400, 0), 'saw0', f); n.go();
  },
};
