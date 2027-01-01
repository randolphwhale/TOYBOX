// W3-11 SFX library: every procedural sound recipe. A recipe is (out, t, p) => void: out = a GainNode, t = start time,
// p = pitch multiplier (1 = as designed). Sounds are short, soft-edged (filtered squares / triangles, band-passed noise) and
// tuned to C major-ish intervals so repeats never grate. Volumes peak around 0.1-0.3 per voice; the bus + limiter do the rest.
// Exports: R (recipes), SFX_ALIAS (old / alternative names -> recipe), UI_SOUNDS (routed to the UI bus), HEAVY, PRIORITY,
//          SFX_GROUPS (name lists per category, for docs / the sound browser).
import { tone, noise, arp, N } from './core.js';

// bubbles: soft notes that slide up, out of step and in no order of pitch, or they would play a scale. drops: small high ones that fall back on the water, ever fainter
const bubbles = (o, t, p, n, over, lo, hi, vol) => { for (let i = 0; i < n; i++) { const k = Math.pow((i + Math.random() * 1.4) / (n + 0.4), 1.15), f = (lo + (hi - lo) * (k * 0.25 + Math.pow(Math.random(), 1.4) * 0.75)) * p, d = 0.045 + 24 / f * (0.7 + Math.random() * 0.6); tone(o, t + k * over, { type: 'sine', f, f2: f * (1.35 + Math.random() * 0.4), dur: d, vol: vol * (1 - 0.65 * k), attack: 0.006 }); } };
const drops = (o, t, p, n, over, vol) => { for (let i = 0; i < n; i++) { const k = (i + Math.random()) / n, f = (950 + 1300 * Math.random()) * p; tone(o, t + k * over, { type: 'sine', f, f2: f * 1.28, dur: 0.035 + Math.random() * 0.03, vol: vol * (1 - 0.7 * k) * (0.6 + 0.4 * Math.random()), attack: 0.003 }); } };

const R = {
  // ===================== classic (pre-W3) =====================
  jump: (o, t, p) => tone(o, t, { type: 'square', f: 300 * p, f2: 620 * p, dur: 0.14, vol: 0.16, filter: 2800 }),
  jump2: (o, t, p) => { tone(o, t, { type: 'square', f: 360 * p, f2: 760 * p, dur: 0.12, vol: 0.15, filter: 3000 }); tone(o, t + 0.07, { type: 'triangle', f: 760 * p, f2: 1100 * p, dur: 0.12, vol: 0.14 }); },
  land: (o, t, p) => { noise(o, t, { dur: 0.08, vol: 0.22, f: 500 * p, f2: 150 }); tone(o, t, { type: 'sine', f: 130 * p, f2: 70, dur: 0.08, vol: 0.2 }); },
  coin: (o, t, p) => { tone(o, t, { type: 'square', f: N(23) * p, dur: 0.06, vol: 0.12, filter: 4000 }); tone(o, t + 0.055, { type: 'square', f: N(28) * p, dur: 0.22, vol: 0.13, filter: 4500 }); },
  key: (o, t, p) => arp(o, t, [12, 16, 19, 24, 28], { step: 0.05, type: 'triangle', vol: 0.2, p }),
  star: (o, t, p) => { arp(o, t, [12, 16, 19, 24, 19, 24, 28, 31], { step: 0.07, type: 'square', vol: 0.1, dur: 0.2, p, filter: 4000 }); arp(o, t, [0, 4, 7, 12], { step: 0.14, type: 'triangle', vol: 0.18, dur: 0.3, p }); },
  stomp: (o, t, p) => { tone(o, t, { type: 'square', f: 520 * p, f2: 140 * p, dur: 0.12, vol: 0.16, filter: 2000 }); noise(o, t, { dur: 0.06, vol: 0.15, f: 1500 }); },
  powerup: (o, t, p) => { for (let i = 0; i < 8; i++) tone(o, t + i * 0.045, { type: 'square', f: N(7 + i * 2) * p, f2: N(12 + i * 2) * p, dur: 0.08, vol: 0.09, filter: 3500 }); tone(o, t, { type: 'triangle', f: N(0) * p, f2: N(24) * p, dur: 0.4, vol: 0.12 }); },
  hurt: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 520 * p, f2: 160 * p, dur: 0.28, vol: 0.2, vib: 40, vibRate: 22, filter: 1800 }); noise(o, t, { dur: 0.07, vol: 0.16, f: 1100, f2: 300 }); },
  die: (o, t, p) => { arp(o, t, [7, 6, 5, 4, 3, 2], { step: 0.11, type: 'square', vol: 0.1, dur: 0.16, p, filter: 2500 }); tone(o, t + 0.66, { type: 'triangle', f: N(-12) * p, f2: N(-24) * p, dur: 0.5, vol: 0.18 }); },
  spring: (o, t, p) => tone(o, t, { type: 'triangle', f: 180 * p, f2: 900 * p, dur: 0.32, vol: 0.22, vib: 60, vibRate: 18, curve: 'exp' }),
  pound: (o, t, p) => { tone(o, t, { type: 'sine', f: 160 * p, f2: 40, dur: 0.3, vol: 0.32 }); noise(o, t, { dur: 0.22, vol: 0.24, f: 900, f2: 120 }); },
  fire: (o, t, p) => { noise(o, t, { dur: 0.18, vol: 0.18, type: 'bandpass', f: 1800 * p, f2: 500, q: 1.2 }); tone(o, t, { type: 'triangle', f: 700 * p, f2: 300 * p, dur: 0.12, vol: 0.1 }); },
  shoot: (o, t, p) => tone(o, t, { type: 'square', f: 900 * p, f2: 220 * p, dur: 0.14, vol: 0.12, filter: 3000 }),
  break: (o, t, p) => { noise(o, t, { dur: 0.25, vol: 0.32, type: 'bandpass', f: 1200 * p, f2: 300, q: 0.7 }); for (let i = 0; i < 3; i++) tone(o, t + i * 0.04, { type: 'square', f: (300 - i * 60) * p, dur: 0.05, vol: 0.08, filter: 1500 }); },
  switch: (o, t, p) => { tone(o, t, { type: 'square', f: 880 * p, dur: 0.04, vol: 0.12, filter: 3000 }); tone(o, t + 0.06, { type: 'square', f: 1320 * p, dur: 0.06, vol: 0.12, filter: 3000 }); },
  door: (o, t, p) => { noise(o, t, { dur: 0.5, vol: 0.12, type: 'bandpass', f: 300 * p, f2: 600, q: 2 }); tone(o, t, { type: 'triangle', f: 110 * p, f2: 150 * p, dur: 0.5, vol: 0.15 }); },
  splash: (o, t, p) => { noise(o, t, { dur: 0.4, vol: 0.3, type: 'bandpass', f: 1600 * p, f2: 400, q: 0.6 }); tone(o, t, { type: 'sine', f: 400 * p, f2: 900 * p, dur: 0.08, vol: 0.1 }); },
  cannon: (o, t, p) => { tone(o, t, { type: 'sine', f: 120 * p, f2: 35, dur: 0.45, vol: 0.32 }); noise(o, t, { dur: 0.45, vol: 0.27, f: 1400, f2: 90 }); },
  win: (o, t, p) => { const mel = [0, 4, 7, 12, 7, 12, 16, 19, 24]; mel.forEach((n, i) => tone(o, t + i * 0.11, { type: 'square', f: N(n) * p, dur: 0.2, vol: 0.1, filter: 3500 })); [0, 4, 7].forEach((n) => tone(o, t + 0.99, { type: 'triangle', f: N(n + 12) * p, dur: 1.0, vol: 0.12, vib: 4 })); },
  ui: (o, t, p) => tone(o, t, { type: 'triangle', f: 1000 * p, f2: 1300 * p, dur: 0.05, vol: 0.12 }),
  kick: (o, t, p) => { tone(o, t, { type: 'square', f: 240 * p, f2: 520 * p, dur: 0.07, vol: 0.14, filter: 2000 }); noise(o, t, { dur: 0.05, vol: 0.12, f: 2500 }); },
  thump: (o, t, p) => { tone(o, t, { type: 'sine', f: 150 * p, f2: 46 * p, dur: 0.2, vol: 0.34 }); tone(o, t, { type: 'triangle', f: 320 * p, f2: 90 * p, dur: 0.07, vol: 0.16 }); noise(o, t, { dur: 0.09, vol: 0.2, f: 1500 * p, f2: 200 }); }, // the ending of a combo lands
  explode: (o, t, p) => { noise(o, t, { dur: 0.7, vol: 0.32, f: 1800 * p, f2: 60 }); tone(o, t, { type: 'sine', f: 90 * p, f2: 30, dur: 0.6, vol: 0.3 }); },
  checkpoint: (o, t, p) => arp(o, t, [7, 12, 16, 19, 24], { step: 0.07, type: 'triangle', vol: 0.2, dur: 0.22, p }),
  oneup: (o, t, p) => arp(o, t, [16, 19, 28, 24, 26, 31], { step: 0.08, type: 'square', vol: 0.1, dur: 0.14, p, filter: 4000 }),
  whoosh: (o, t, p) => noise(o, t, { dur: 0.32, vol: 0.28, type: 'bandpass', f: 500 * p, f2: 2400 * p, q: 1.5, attack: 0.08 }),
  engine: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 70 * p, f2: 90 * p, dur: 0.25, vol: 0.08, filter: 600, curve: 'lin' }); },
  pop: (o, t, p) => { noise(o, t, { dur: 0.08, vol: 0.35, type: 'bandpass', f: 2200 * p, q: 0.9 }); tone(o, t, { type: 'sine', f: 600 * p, f2: 180 * p, dur: 0.1, vol: 0.2 }); },
  confetti: (o, t, p) => { noise(o, t, { dur: 0.12, vol: 0.3, type: 'bandpass', f: 1500 * p, q: 0.7 }); tone(o, t, { type: 'sine', f: 200 * p, f2: 60, dur: 0.18, vol: 0.26 }); for (let i = 0; i < 6; i++) tone(o, t + 0.05 + i * 0.035, { type: 'triangle', f: (1400 + i * 260) * p, dur: 0.05, vol: 0.05 }); },
  rocket: (o, t, p) => { noise(o, t, { dur: 0.7, vol: 0.18, type: 'bandpass', f: 600 * p, f2: 3200 * p, q: 2, attack: 0.05 }); tone(o, t, { type: 'sine', f: 400 * p, f2: 1600 * p, dur: 0.7, vol: 0.05, curve: 'lin' }); },
  firework: (o, t, p) => { noise(o, t, { dur: 0.9, vol: 0.3, f: 2400 * p, f2: 80 }); tone(o, t, { type: 'sine', f: 110 * p, f2: 40, dur: 0.5, vol: 0.22 }); for (let i = 0; i < 10; i++) noise(o, t + 0.25 + i * 0.07, { dur: 0.03, vol: 0.1, type: 'highpass', f: 5000 }); },
  bubble: (o, t, p) => tone(o, t, { type: 'sine', f: 500 * p, f2: 1400 * p, dur: 0.09, vol: 0.18 }),
  quack: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 520 * p, f2: 380 * p, dur: 0.16, vol: 0.14, filter: 1400, vib: 30, vibRate: 30 }); tone(o, t + 0.02, { type: 'square', f: 260 * p, f2: 200 * p, dur: 0.12, vol: 0.06, filter: 900 }); },
  squeak: (o, t, p) => tone(o, t, { type: 'triangle', f: 1300 * p, f2: 2100 * p, dur: 0.12, vol: 0.16, vib: 90, vibRate: 25 }),
  dice: (o, t, p) => { for (let i = 0; i < 4; i++) { noise(o, t + i * 0.07, { dur: 0.03, vol: 0.2 - i * 0.04, type: 'bandpass', f: 2600 * p, q: 3 }); tone(o, t + i * 0.07, { type: 'square', f: 900 * p, dur: 0.02, vol: 0.05, filter: 3000 }); } },
  domino: (o, t, p) => { noise(o, t, { dur: 0.03, vol: 0.25, type: 'bandpass', f: 3000 * p, q: 4 }); tone(o, t, { type: 'triangle', f: 1100 * p, f2: 700 * p, dur: 0.04, vol: 0.08 }); },
  crack: (o, t, p) => { noise(o, t, { dur: 0.06, vol: 0.28, type: 'highpass', f: 2500 * p }); tone(o, t, { type: 'square', f: 220 * p, f2: 120 * p, dur: 0.05, vol: 0.08, filter: 1200 }); },
  crumble: (o, t, p) => { noise(o, t, { dur: 0.5, vol: 0.32, f: 900 * p, f2: 120 }); for (let i = 0; i < 6; i++) noise(o, t + 0.05 + i * 0.06, { dur: 0.05, vol: 0.14, type: 'bandpass', f: (700 + ((i * 397) % 900)) * p, q: 2 }); tone(o, t, { type: 'sine', f: 90 * p, f2: 40, dur: 0.3, vol: 0.25 }); },
  arcade: (o, t, p) => arp(o, t, [0, 7, 12, 16, 19, 24], { step: 0.05, type: 'square', vol: 0.08, dur: 0.08, p, filter: 4000 }),
  blip: (o, t, p) => tone(o, t, { type: 'square', f: 880 * p, dur: 0.04, vol: 0.08, filter: 5000 }),
  pinball: (o, t, p) => { tone(o, t, { type: 'square', f: 1568 * p, dur: 0.05, vol: 0.08, filter: 5000 }); tone(o, t + 0.05, { type: 'square', f: 2093 * p, dur: 0.07, vol: 0.08, filter: 5000 }); },

  // ===================== water, for the successor (w, 1 Jan 2027) =====================
  // What one hears of water is air caught in it: every bubble is a short soft note that slides up. Deep water swallows him: a soft blow, a wash that closes over him,
  // then a trail of low bubbles. Thin water has no depth to ring: a bright slap and a few drops. Every one is kept in three versions.
  water_in: (o, t, p) => { tone(o, t, { type: 'sine', f: 150 * p, f2: 52 * p, dur: 0.26, vol: 0.25, attack: 0.004 }); noise(o, t, { dur: 0.16, vol: 0.16, f: 3000 * p, f2: 700, q: 0.5, attack: 0.004 }); noise(o, t + 0.05, { dur: 0.62, vol: 0.18, f: 1500 * p, f2: 240, q: 0.6, attack: 0.07 });
    bubbles(o, t + 0.13, p, 11, 0.62, 240, 720, 0.085); drops(o, t + 0.30, p, 5, 0.42, 0.030); },
  water_slip: (o, t, p) => { tone(o, t, { type: 'sine', f: 190 * p, f2: 90 * p, dur: 0.16, vol: 0.14, attack: 0.012 }); noise(o, t, { dur: 0.34, vol: 0.13, f: 1700 * p, f2: 380, q: 0.6, attack: 0.03 }); bubbles(o, t + 0.07, p, 5, 0.3, 340, 820, 0.06); },
  water_duck: (o, t, p) => { tone(o, t, { type: 'sine', f: 420 * p, f2: 150 * p, dur: 0.14, vol: 0.16, attack: 0.01 }); noise(o, t, { dur: 0.26, vol: 0.09, f: 900 * p, f2: 260, q: 0.7, attack: 0.03 }); bubbles(o, t + 0.1, p, 6, 0.36, 260, 620, 0.07); },
  water_out: (o, t, p) => { noise(o, t, { dur: 0.3, vol: 0.20, type: 'bandpass', f: 520 * p, f2: 1900 * p, q: 0.7, attack: 0.07 }); tone(o, t, { type: 'sine', f: 170 * p, f2: 380 * p, dur: 0.15, vol: 0.13, attack: 0.02 }); drops(o, t + 0.14, p, 9, 0.5, 0.045); noise(o, t + 0.24, { dur: 0.34, vol: 0.03, type: 'highpass', f: 3200, q: 0.5, attack: 0.12 }); },
  water_stroke: (o, t, p) => { noise(o, t, { dur: 0.34, vol: 0.21, f: 320 * p, f2: 820 * p, q: 0.8, attack: 0.11 }); bubbles(o, t + 0.12, p, 4, 0.24, 300, 640, 0.075); },
  water_step: (o, t, p) => { noise(o, t, { dur: 0.085, vol: 0.20, type: 'bandpass', f: 1500 * p, f2: 900 * p, q: 0.7, attack: 0.006 }); tone(o, t, { type: 'sine', f: 330 * p, f2: 520 * p, dur: 0.06, vol: 0.09, attack: 0.006 }); drops(o, t + 0.045, p, 3, 0.11, 0.045); },
  water_slap: (o, t, p) => { noise(o, t, { dur: 0.2, vol: 0.28, type: 'bandpass', f: 1900 * p, f2: 800 * p, q: 0.5, attack: 0.004 }); tone(o, t, { type: 'sine', f: 240 * p, f2: 110 * p, dur: 0.09, vol: 0.17, attack: 0.004 }); drops(o, t + 0.09, p, 8, 0.34, 0.05); },

  // ===================== W3-11: names that used to be aliases now have their own voice =====================
  swing: (o, t, p) => { noise(o, t, { dur: 0.16, vol: 0.24, type: 'bandpass', f: 900 * p, f2: 2600 * p, q: 2.2, attack: 0.03 }); tone(o, t, { type: 'sine', f: 300 * p, f2: 180 * p, dur: 0.12, vol: 0.05 }); },
  slash: (o, t, p) => { noise(o, t, { dur: 0.12, vol: 0.26, type: 'highpass', f: 2600 * p, f2: 6000 * p, attack: 0.01 }); noise(o, t + 0.02, { dur: 0.08, vol: 0.14, type: 'bandpass', f: 1400 * p, q: 3 }); },
  // the Discus (systems/discus.js)
  disc_throw: (o, t, p) => { noise(o, t, { dur: 0.2, vol: 0.24, type: 'bandpass', f: 900 * p, f2: 2600 * p, q: 1.6, attack: 0.02 }); tone(o, t, { type: 'triangle', f: 420 * p, f2: 900 * p, dur: 0.12, vol: 0.09 }); },
  disc_throw_big: (o, t, p) => { noise(o, t, { dur: 0.32, vol: 0.28, type: 'bandpass', f: 600 * p, f2: 2800 * p, q: 1.3, attack: 0.03 }); tone(o, t, { type: 'triangle', f: 330 * p, f2: 990 * p, dur: 0.2, vol: 0.12 }); },
  disc_hum: (o, t, p) => { tone(o, t, { type: 'triangle', f: 300 * p, f2: 340 * p, dur: 0.15, vol: 0.035, attack: 0.04 }); noise(o, t, { dur: 0.14, vol: 0.03, type: 'bandpass', f: 1500 * p, q: 3, attack: 0.05 }); },
  disc_hit: (o, t, p) => { tone(o, t, { type: 'square', f: 380 * p, f2: 150 * p, dur: 0.09, vol: 0.15, filter: 2200 }); tone(o, t, { type: 'triangle', f: 1180 * p, f2: 880 * p, dur: 0.1, vol: 0.1 }); noise(o, t, { dur: 0.05, vol: 0.18, f: 1800 }); },
  disc_clink: (o, t, p) => { tone(o, t, { type: 'triangle', f: 1500 * p, f2: 1250 * p, dur: 0.08, vol: 0.11, attack: 0.001 }); noise(o, t, { dur: 0.04, vol: 0.12, f: 1300 }); },
  disc_bounce: (o, t, p) => { tone(o, t, { type: 'triangle', f: 240 * p, f2: 820 * p, dur: 0.2, vol: 0.2 }); tone(o, t + 0.05, { type: 'sine', f: 980 * p, f2: 1480 * p, dur: 0.16, vol: 0.1 }); },
  disc_catch: (o, t, p) => { noise(o, t, { dur: 0.05, vol: 0.2, f: 900 * p, f2: 300 }); tone(o, t, { type: 'triangle', f: 620 * p, f2: 820 * p, dur: 0.07, vol: 0.12 }); },
  clang: (o, t, p) => { for (const [m, v] of [[1, 0.12], [2.41, 0.07], [3.93, 0.05], [5.4, 0.03]]) tone(o, t, { type: 'sine', f: 620 * p * m, dur: 0.35 / Math.sqrt(m), vol: v, attack: 0.001 }); noise(o, t, { dur: 0.03, vol: 0.2, type: 'highpass', f: 4000 }); },
  bow: (o, t, p) => { tone(o, t, { type: 'triangle', f: 220 * p, f2: 140 * p, dur: 0.12, vol: 0.16, attack: 0.001 }); noise(o, t + 0.01, { dur: 0.2, vol: 0.15, type: 'bandpass', f: 1800 * p, f2: 900, q: 2, attack: 0.02 }); },
  laser: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 1800 * p, f2: 300 * p, dur: 0.16, vol: 0.09, filter: 3500 }); tone(o, t, { type: 'square', f: 1200 * p, f2: 240 * p, dur: 0.12, vol: 0.05, filter: 2500 }); },
  blast: (o, t, p) => { tone(o, t, { type: 'sine', f: 140 * p, f2: 45, dur: 0.35, vol: 0.28 }); noise(o, t, { dur: 0.3, vol: 0.24, f: 2200 * p, f2: 200 }); tone(o, t, { type: 'square', f: 500 * p, f2: 120 * p, dur: 0.12, vol: 0.06, filter: 1500 }); },
  reload: (o, t, p) => { noise(o, t, { dur: 0.04, vol: 0.2, type: 'bandpass', f: 2200 * p, q: 4 }); noise(o, t + 0.12, { dur: 0.05, vol: 0.24, type: 'bandpass', f: 1500 * p, q: 4 }); tone(o, t + 0.12, { type: 'square', f: 300 * p, dur: 0.03, vol: 0.06, filter: 1200 }); },
  empty: (o, t, p) => { noise(o, t, { dur: 0.03, vol: 0.16, type: 'bandpass', f: 1600 * p, q: 5 }); tone(o, t, { type: 'triangle', f: 240 * p, f2: 200 * p, dur: 0.06, vol: 0.08 }); },
  cast: (o, t, p) => { for (let i = 0; i < 5; i++) tone(o, t + i * 0.04, { type: 'sine', f: N(12 + [0, 4, 7, 11, 14][i]) * p, dur: 0.35, vol: 0.07, vib: 6, vibRate: 7 }); noise(o, t, { dur: 0.4, vol: 0.08, type: 'bandpass', f: 3000 * p, f2: 6000, q: 3, attack: 0.1 }); },
  magic: (o, t, p) => { for (let i = 0; i < 6; i++) tone(o, t + i * 0.05, { type: 'sine', f: N(19 + [0, 5, 7, 12, 17, 19][i]) * p, dur: 0.25, vol: 0.06 }); tone(o, t, { type: 'triangle', f: N(7) * p, f2: N(19) * p, dur: 0.35, vol: 0.06 }); },
  zap: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 900 * p, f2: 1600 * p, dur: 0.1, vol: 0.08, vib: 300, vibRate: 60, filter: 4000 }); noise(o, t, { dur: 0.12, vol: 0.12, type: 'highpass', f: 3500 * p }); },
  freeze: (o, t, p) => { for (let i = 0; i < 6; i++) tone(o, t + i * 0.03, { type: 'sine', f: N(28 + ((i * 5) % 12)) * p, dur: 0.3, vol: 0.05 }); noise(o, t, { dur: 0.35, vol: 0.1, type: 'highpass', f: 6000, attack: 0.05 }); },
  heal: (o, t, p) => { arp(o, t, [12, 16, 19, 24], { step: 0.07, type: 'sine', vol: 0.12, dur: 0.4, p }); tone(o, t + 0.28, { type: 'triangle', f: N(28) * p, dur: 0.5, vol: 0.07, vib: 5 }); },
  gallop: (o, t, p) => { for (const d of [0, 0.09, 0.2]) { noise(o, t + d, { dur: 0.05, vol: 0.18, type: 'bandpass', f: 700 * p, q: 2 }); tone(o, t + d, { type: 'sine', f: 160 * p, f2: 90, dur: 0.06, vol: 0.14 }); } },
  neigh: (o, t, p) => tone(o, t, { type: 'sawtooth', f: 700 * p, f2: 420 * p, dur: 0.45, vol: 0.09, vib: 60, vibRate: 14, filter: 1800, curve: 'lin' }),
  roar: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 160 * p, f2: 90 * p, dur: 0.7, vol: 0.14, vib: 14, vibRate: 11, filter: 900, attack: 0.08 }); noise(o, t, { dur: 0.7, vol: 0.18, type: 'bandpass', f: 500 * p, f2: 260, q: 1.2, attack: 0.08 }); },
  thrust: (o, t, p) => noise(o, t, { dur: 0.3, vol: 0.18, type: 'bandpass', f: 400 * p, f2: 900 * p, q: 1.4, attack: 0.04 }),
  whistle: (o, t, p) => { tone(o, t, { type: 'sine', f: 2100 * p, dur: 0.22, vol: 0.09, vib: 80, vibRate: 32 }); noise(o, t, { dur: 0.22, vol: 0.04, type: 'bandpass', f: 2100 * p, q: 8 }); },
  cheer: (o, t, p) => { for (let i = 0; i < 9; i++) noise(o, t + i * 0.05, { dur: 0.5, vol: 0.06, type: 'bandpass', f: (700 + ((i * 317) % 1200)) * p, q: 3, attack: 0.08 }); arp(o, t + 0.1, [12, 16, 19], { step: 0.08, type: 'triangle', vol: 0.06, dur: 0.3, p }); },
  bounce: (o, t, p) => tone(o, t, { type: 'sine', f: 220 * p, f2: 520 * p, dur: 0.16, vol: 0.2, vib: 20, vibRate: 12 }),
  pickup: (o, t, p) => { tone(o, t, { type: 'triangle', f: N(19) * p, dur: 0.07, vol: 0.14 }); tone(o, t + 0.06, { type: 'triangle', f: N(26) * p, dur: 0.16, vol: 0.14 }); },
  equip: (o, t, p) => { noise(o, t, { dur: 0.05, vol: 0.16, type: 'bandpass', f: 2500 * p, q: 3 }); arp(o, t + 0.03, [7, 14, 19], { step: 0.05, type: 'triangle', vol: 0.11, dur: 0.14, p }); },
  unlock: (o, t, p) => { noise(o, t, { dur: 0.05, vol: 0.18, type: 'bandpass', f: 1800 * p, q: 4 }); tone(o, t + 0.05, { type: 'square', f: 600 * p, dur: 0.04, vol: 0.06, filter: 2000 }); arp(o, t + 0.12, [12, 16, 19, 24], { step: 0.06, type: 'triangle', vol: 0.12, dur: 0.25, p }); },
  rumble: (o, t, p) => { noise(o, t, { dur: 0.9, vol: 0.26, f: 260 * p, f2: 80, attack: 0.1 }); tone(o, t, { type: 'sine', f: 55 * p, f2: 40, dur: 0.9, vol: 0.2, attack: 0.1 }); },
  alarm: (o, t, p) => { for (let i = 0; i < 3; i++) { tone(o, t + i * 0.24, { type: 'square', f: 880 * p, dur: 0.11, vol: 0.06, filter: 2200 }); tone(o, t + i * 0.24 + 0.12, { type: 'square', f: 660 * p, dur: 0.11, vol: 0.06, filter: 2200 }); } },
  warp: (o, t, p) => { tone(o, t, { type: 'sine', f: 200 * p, f2: 1600 * p, dur: 0.5, vol: 0.12, vib: 30, vibRate: 9 }); tone(o, t, { type: 'triangle', f: 300 * p, f2: 2400 * p, dur: 0.5, vol: 0.06 }); noise(o, t, { dur: 0.5, vol: 0.08, type: 'bandpass', f: 800, f2: 5000, q: 4 }); },
  crash: (o, t, p) => { noise(o, t, { dur: 0.6, vol: 0.32, type: 'bandpass', f: 1100 * p, f2: 200, q: 0.6 }); tone(o, t, { type: 'sine', f: 110 * p, f2: 40, dur: 0.4, vol: 0.28 }); for (let i = 0; i < 5; i++) noise(o, t + 0.06 + i * 0.05, { dur: 0.04, vol: 0.12, type: 'bandpass', f: (2000 + i * 500) * p, q: 3 }); },
  bell: (o, t, p) => { for (const [m, v, d] of [[1, 0.14, 1.4], [2.76, 0.05, 0.6], [5.4, 0.025, 0.3]]) tone(o, t, { type: 'sine', f: N(24) * p * m, dur: d, vol: v, attack: 0.002 }); },

  // ===================== W3-11 UI (routed to the UI bus) =====================
  ui_click: (o, t, p) => { tone(o, t, { type: 'triangle', f: 1400 * p, f2: 1100 * p, dur: 0.035, vol: 0.12, attack: 0.001 }); noise(o, t, { dur: 0.012, vol: 0.06, type: 'highpass', f: 5000 }); },
  ui_hover: (o, t, p) => tone(o, t, { type: 'sine', f: 1900 * p, dur: 0.03, vol: 0.04, attack: 0.002 }),
  ui_back: (o, t, p) => { tone(o, t, { type: 'triangle', f: 900 * p, f2: 600 * p, dur: 0.07, vol: 0.11 }); },
  ui_open: (o, t, p) => { tone(o, t, { type: 'triangle', f: N(16) * p, dur: 0.06, vol: 0.09 }); tone(o, t + 0.05, { type: 'triangle', f: N(23) * p, dur: 0.1, vol: 0.09 }); noise(o, t, { dur: 0.12, vol: 0.05, type: 'bandpass', f: 1200, f2: 3000, q: 1.5 }); },
  ui_close: (o, t, p) => { tone(o, t, { type: 'triangle', f: N(23) * p, dur: 0.05, vol: 0.08 }); tone(o, t + 0.05, { type: 'triangle', f: N(16) * p, dur: 0.08, vol: 0.08 }); noise(o, t, { dur: 0.1, vol: 0.04, type: 'bandpass', f: 3000, f2: 1200, q: 1.5 }); },
  ui_tab: (o, t, p) => { tone(o, t, { type: 'square', f: 1200 * p, dur: 0.03, vol: 0.05, filter: 3000 }); tone(o, t + 0.035, { type: 'triangle', f: 1600 * p, dur: 0.04, vol: 0.07 }); },
  ui_page: (o, t, p) => noise(o, t, { dur: 0.14, vol: 0.12, type: 'bandpass', f: 2400 * p, f2: 4200 * p, q: 1.2, attack: 0.02 }),
  ui_toggle_on: (o, t, p) => { tone(o, t, { type: 'triangle', f: N(19) * p, dur: 0.05, vol: 0.1 }); tone(o, t + 0.045, { type: 'triangle', f: N(26) * p, dur: 0.08, vol: 0.1 }); },
  ui_toggle_off: (o, t, p) => { tone(o, t, { type: 'triangle', f: N(26) * p, dur: 0.05, vol: 0.09 }); tone(o, t + 0.045, { type: 'triangle', f: N(19) * p, dur: 0.08, vol: 0.08 }); },
  ui_error: (o, t, p) => { tone(o, t, { type: 'square', f: 220 * p, dur: 0.09, vol: 0.07, filter: 1200 }); tone(o, t + 0.11, { type: 'square', f: 185 * p, dur: 0.14, vol: 0.07, filter: 1100 }); },
  ui_confirm: (o, t, p) => arp(o, t, [12, 19, 24], { step: 0.055, type: 'triangle', vol: 0.11, dur: 0.16, p }),
  ui_select: (o, t, p) => { tone(o, t, { type: 'triangle', f: N(24) * p, dur: 0.06, vol: 0.1 }); tone(o, t, { type: 'sine', f: N(31) * p, dur: 0.08, vol: 0.04 }); },
  ui_slider: (o, t, p) => tone(o, t, { type: 'sine', f: 700 * p, dur: 0.025, vol: 0.06, attack: 0.001 }),
  ui_type: (o, t, p) => noise(o, t, { dur: 0.02, vol: 0.08, type: 'bandpass', f: 3200 * p, q: 3, attack: 0.001 }),
  ui_place: (o, t, p) => { tone(o, t, { type: 'sine', f: 240 * p, f2: 150 * p, dur: 0.08, vol: 0.18 }); noise(o, t, { dur: 0.04, vol: 0.1, type: 'bandpass', f: 1400 * p, q: 2 }); tone(o, t + 0.03, { type: 'triangle', f: N(19) * p, dur: 0.06, vol: 0.05 }); },
  ui_delete: (o, t, p) => { noise(o, t, { dur: 0.16, vol: 0.14, type: 'bandpass', f: 2600 * p, f2: 500, q: 1.4 }); tone(o, t, { type: 'triangle', f: 500 * p, f2: 200 * p, dur: 0.12, vol: 0.08 }); },
  ui_undo: (o, t, p) => tone(o, t, { type: 'triangle', f: 1100 * p, f2: 700 * p, dur: 0.09, vol: 0.09, curve: 'lin' }),
  ui_redo: (o, t, p) => tone(o, t, { type: 'triangle', f: 700 * p, f2: 1100 * p, dur: 0.09, vol: 0.09, curve: 'lin' }),
  ui_rotate: (o, t, p) => { noise(o, t, { dur: 0.06, vol: 0.08, type: 'bandpass', f: 1800 * p, q: 5 }); tone(o, t + 0.02, { type: 'sine', f: 900 * p, dur: 0.04, vol: 0.05 }); },
  ui_snap: (o, t, p) => { noise(o, t, { dur: 0.015, vol: 0.12, type: 'highpass', f: 3500 * p }); tone(o, t, { type: 'sine', f: 1500 * p, dur: 0.03, vol: 0.05 }); },
  ui_save: (o, t, p) => { arp(o, t, [7, 12, 16], { step: 0.06, type: 'sine', vol: 0.1, dur: 0.2, p }); noise(o, t, { dur: 0.08, vol: 0.05, type: 'bandpass', f: 4000, q: 2 }); },
  ui_notify: (o, t, p) => { tone(o, t, { type: 'sine', f: N(28) * p, dur: 0.18, vol: 0.09 }); tone(o, t + 0.1, { type: 'sine', f: N(35) * p, dur: 0.3, vol: 0.08 }); },
  ui_purchase: (o, t, p) => { noise(o, t, { dur: 0.05, vol: 0.12, type: 'bandpass', f: 3500 * p, q: 3 }); arp(o, t + 0.04, [24, 28, 31], { step: 0.045, type: 'square', vol: 0.06, dur: 0.12, p, filter: 4500 }); tone(o, t + 0.2, { type: 'sine', f: N(36) * p, dur: 0.35, vol: 0.05 }); },
  ui_start: (o, t, p) => { arp(o, t, [0, 7, 12, 16, 19, 24], { step: 0.05, type: 'triangle', vol: 0.1, dur: 0.22, p }); noise(o, t, { dur: 0.35, vol: 0.06, type: 'bandpass', f: 800, f2: 5000, q: 1.2, attack: 0.1 }); },

  // ===================== W3-11 movement =====================
  step_grass: (o, t, p) => noise(o, t, { dur: 0.06, vol: 0.09, type: 'bandpass', f: 2200 * p, q: 0.9, attack: 0.005 }),
  step_stone: (o, t, p) => { noise(o, t, { dur: 0.035, vol: 0.1, type: 'bandpass', f: 1500 * p, q: 2 }); tone(o, t, { type: 'sine', f: 180 * p, f2: 120, dur: 0.04, vol: 0.06 }); },
  step_wood: (o, t, p) => { tone(o, t, { type: 'triangle', f: 320 * p, f2: 220 * p, dur: 0.06, vol: 0.1 }); noise(o, t, { dur: 0.03, vol: 0.06, type: 'bandpass', f: 900 * p, q: 3 }); },
  step_metal: (o, t, p) => { tone(o, t, { type: 'sine', f: 900 * p, dur: 0.09, vol: 0.04 }); tone(o, t, { type: 'sine', f: 1420 * p, dur: 0.06, vol: 0.03 }); noise(o, t, { dur: 0.025, vol: 0.08, type: 'highpass', f: 3000 }); },
  step_sand: (o, t, p) => noise(o, t, { dur: 0.09, vol: 0.08, type: 'highpass', f: 3500 * p, attack: 0.02 }),
  step_snow: (o, t, p) => { noise(o, t, { dur: 0.1, vol: 0.1, type: 'bandpass', f: 1200 * p, q: 1.2, attack: 0.02 }); noise(o, t + 0.03, { dur: 0.05, vol: 0.05, type: 'highpass', f: 4000 }); },
  step_water: (o, t, p) => { noise(o, t, { dur: 0.12, vol: 0.1, type: 'bandpass', f: 1400 * p, f2: 700, q: 1 }); tone(o, t, { type: 'sine', f: 500 * p, f2: 900 * p, dur: 0.05, vol: 0.04 }); },
  jump_triple: (o, t, p) => { tone(o, t, { type: 'square', f: 400 * p, f2: 900 * p, dur: 0.12, vol: 0.12, filter: 3200 }); arp(o, t + 0.08, [19, 24, 28, 31], { step: 0.045, type: 'triangle', vol: 0.1, dur: 0.12, p }); },
  wall_kick: (o, t, p) => { noise(o, t, { dur: 0.04, vol: 0.18, type: 'bandpass', f: 1200 * p, q: 2 }); tone(o, t + 0.02, { type: 'square', f: 420 * p, f2: 840 * p, dur: 0.1, vol: 0.11, filter: 2800 }); },
  long_jump: (o, t, p) => { tone(o, t, { type: 'square', f: 260 * p, f2: 560 * p, dur: 0.22, vol: 0.12, filter: 2400, curve: 'lin' }); noise(o, t, { dur: 0.3, vol: 0.12, type: 'bandpass', f: 600, f2: 2000, q: 1.6, attack: 0.05 }); },
  dive: (o, t, p) => { noise(o, t, { dur: 0.22, vol: 0.18, type: 'bandpass', f: 1600 * p, f2: 500, q: 1.5, attack: 0.02 }); tone(o, t, { type: 'triangle', f: 700 * p, f2: 350 * p, dur: 0.16, vol: 0.08 }); },
  roll: (o, t, p) => { noise(o, t, { dur: 0.25, vol: 0.12, type: 'bandpass', f: 500 * p, f2: 900 * p, q: 2, attack: 0.03 }); tone(o, t, { type: 'sine', f: 140 * p, f2: 200 * p, dur: 0.2, vol: 0.06 }); },
  spin: (o, t, p) => { for (let i = 0; i < 3; i++) noise(o, t + i * 0.07, { dur: 0.08, vol: 0.14 - i * 0.03, type: 'bandpass', f: (1400 + i * 400) * p, q: 3, attack: 0.02 }); tone(o, t, { type: 'triangle', f: 600 * p, f2: 1200 * p, dur: 0.22, vol: 0.05 }); },
  slide: (o, t, p) => noise(o, t, { dur: 0.35, vol: 0.12, type: 'bandpass', f: 900 * p, f2: 600 * p, q: 1.5, attack: 0.04 }),
  skid: (o, t, p) => { noise(o, t, { dur: 0.22, vol: 0.14, type: 'bandpass', f: 2800 * p, f2: 1800 * p, q: 6, attack: 0.01 }); },
  ladder: (o, t, p) => { tone(o, t, { type: 'triangle', f: 380 * p, dur: 0.05, vol: 0.08 }); noise(o, t, { dur: 0.03, vol: 0.06, type: 'bandpass', f: 1100 * p, q: 3 }); },
  swim_stroke: (o, t, p) => { noise(o, t, { dur: 0.25, vol: 0.1, type: 'bandpass', f: 700 * p, f2: 1500 * p, q: 1.2, attack: 0.06 }); tone(o, t + 0.05, { type: 'sine', f: 600 * p, f2: 1100 * p, dur: 0.06, vol: 0.04 }); },
  ledge_grab: (o, t, p) => { noise(o, t, { dur: 0.05, vol: 0.14, type: 'bandpass', f: 900 * p, q: 2 }); tone(o, t, { type: 'triangle', f: 300 * p, f2: 240 * p, dur: 0.06, vol: 0.08 }); },
  glide: (o, t, p) => { noise(o, t, { dur: 0.6, vol: 0.1, type: 'bandpass', f: 700 * p, f2: 1100 * p, q: 2, attack: 0.15 }); tone(o, t, { type: 'sine', f: N(19) * p, dur: 0.5, vol: 0.04, attack: 0.1, vib: 6 }); },
  pole_swing: (o, t, p) => { noise(o, t, { dur: 0.3, vol: 0.14, type: 'bandpass', f: 600 * p, f2: 1800 * p, q: 2, attack: 0.08 }); tone(o, t + 0.1, { type: 'triangle', f: N(14) * p, f2: N(21) * p, dur: 0.18, vol: 0.06 }); },
  breath: (o, t, p) => { noise(o, t, { dur: 0.5, vol: 0.08, type: 'bandpass', f: 1200 * p, q: 0.8, attack: 0.15 }); for (let i = 0; i < 3; i++) tone(o, t + 0.1 + i * 0.09, { type: 'sine', f: (600 + i * 220) * p, f2: (1200 + i * 300) * p, dur: 0.07, vol: 0.06 }); },

  // ===================== W3-11 combat =====================
  sword_hit: (o, t, p) => { noise(o, t, { dur: 0.08, vol: 0.24, type: 'bandpass', f: 1800 * p, q: 1.2 }); tone(o, t, { type: 'square', f: 300 * p, f2: 120 * p, dur: 0.08, vol: 0.1, filter: 1600 }); tone(o, t, { type: 'sine', f: 1300 * p, dur: 0.1, vol: 0.04 }); },
  shield_block: (o, t, p) => { tone(o, t, { type: 'sine', f: 420 * p, dur: 0.25, vol: 0.1, attack: 0.001 }); tone(o, t, { type: 'sine', f: 1010 * p, dur: 0.15, vol: 0.05, attack: 0.001 }); noise(o, t, { dur: 0.06, vol: 0.2, type: 'bandpass', f: 900 * p, q: 1.5 }); },
  parry: (o, t, p) => { R.clang(o, t, p * 1.3); arp(o, t + 0.05, [19, 26, 31], { step: 0.04, type: 'triangle', vol: 0.09, dur: 0.2, p }); },
  crit: (o, t, p) => { noise(o, t, { dur: 0.1, vol: 0.28, type: 'bandpass', f: 2000 * p, q: 1 }); tone(o, t, { type: 'square', f: 900 * p, f2: 1800 * p, dur: 0.08, vol: 0.08, filter: 3500 }); tone(o, t + 0.06, { type: 'triangle', f: N(31) * p, dur: 0.2, vol: 0.08 }); },
  enemy_hit: (o, t, p) => { tone(o, t, { type: 'square', f: 400 * p, f2: 200 * p, dur: 0.08, vol: 0.12, filter: 1800 }); noise(o, t, { dur: 0.05, vol: 0.14, type: 'bandpass', f: 1500 * p, q: 1.5 }); },
  enemy_die: (o, t, p) => { tone(o, t, { type: 'square', f: 700 * p, f2: 160 * p, dur: 0.22, vol: 0.1, filter: 2200 }); noise(o, t + 0.05, { dur: 0.2, vol: 0.14, type: 'bandpass', f: 2400 * p, f2: 600, q: 1 }); R.pop(o, t + 0.18, p * 1.2); },
  boss_roar: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 110 * p, f2: 70 * p, dur: 1.4, vol: 0.16, vib: 9, vibRate: 7, filter: 700, attack: 0.2 }); tone(o, t, { type: 'sawtooth', f: 165 * p, f2: 98 * p, dur: 1.3, vol: 0.09, vib: 11, vibRate: 9, filter: 900, attack: 0.25 }); noise(o, t, { dur: 1.3, vol: 0.2, type: 'bandpass', f: 400 * p, f2: 180, q: 1, attack: 0.2 }); },
  charge_up: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 200 * p, f2: 1200 * p, dur: 0.8, vol: 0.06, filter: 2200, curve: 'exp', vib: 8, vibRate: 12 }); tone(o, t, { type: 'sine', f: 400 * p, f2: 2400 * p, dur: 0.8, vol: 0.05 }); },
  charge_release: (o, t, p) => { noise(o, t, { dur: 0.3, vol: 0.24, type: 'bandpass', f: 3000 * p, f2: 600, q: 1 }); tone(o, t, { type: 'square', f: 1400 * p, f2: 200 * p, dur: 0.3, vol: 0.09, filter: 3000 }); },
  arrow: (o, t, p) => noise(o, t, { dur: 0.18, vol: 0.12, type: 'bandpass', f: 3000 * p, f2: 1500 * p, q: 4, attack: 0.01 }),
  arrow_hit: (o, t, p) => { tone(o, t, { type: 'triangle', f: 260 * p, f2: 180 * p, dur: 0.12, vol: 0.12, vib: 40, vibRate: 40 }); noise(o, t, { dur: 0.03, vol: 0.14, type: 'bandpass', f: 1500, q: 2 }); },
  poison: (o, t, p) => { for (let i = 0; i < 4; i++) tone(o, t + i * 0.06, { type: 'sine', f: (300 + i * 40) * p, f2: (500 + i * 60) * p, dur: 0.08, vol: 0.08 }); tone(o, t, { type: 'sawtooth', f: N(-6) * p, dur: 0.4, vol: 0.04, filter: 600 }); },
  burn: (o, t, p) => { noise(o, t, { dur: 0.5, vol: 0.18, type: 'bandpass', f: 900 * p, f2: 2400 * p, q: 0.8, attack: 0.05 }); for (let i = 0; i < 5; i++) noise(o, t + 0.05 + i * 0.08, { dur: 0.02, vol: 0.1, type: 'highpass', f: 4000 }); },
  shock: (o, t, p) => { for (let i = 0; i < 4; i++) noise(o, t + i * 0.035, { dur: 0.03, vol: 0.16, type: 'highpass', f: 3000 * p }); tone(o, t, { type: 'square', f: 120 * p, dur: 0.18, vol: 0.06, vib: 80, vibRate: 50, filter: 2000 }); },
  dodge: (o, t, p) => noise(o, t, { dur: 0.18, vol: 0.16, type: 'bandpass', f: 1800 * p, f2: 700 * p, q: 1.8, attack: 0.02 }),
  throw: (o, t, p) => { noise(o, t, { dur: 0.2, vol: 0.16, type: 'bandpass', f: 700 * p, f2: 1600 * p, q: 1.6, attack: 0.03 }); tone(o, t, { type: 'sine', f: 200 * p, f2: 140 * p, dur: 0.06, vol: 0.06 }); },
  shell_kick: (o, t, p) => { tone(o, t, { type: 'square', f: 300 * p, f2: 600 * p, dur: 0.06, vol: 0.12, filter: 2200 }); noise(o, t, { dur: 0.04, vol: 0.14, type: 'bandpass', f: 2200, q: 2 }); },
  combo: (o, t, p) => tone(o, t, { type: 'triangle', f: N(24) * p, dur: 0.12, vol: 0.12 }),

  // ===================== W3-11 vehicles =====================
  engine_start: (o, t, p) => { for (let i = 0; i < 3; i++) noise(o, t + i * 0.09, { dur: 0.07, vol: 0.12, type: 'bandpass', f: 300 * p, q: 2 }); tone(o, t + 0.27, { type: 'sawtooth', f: 50 * p, f2: 110 * p, dur: 0.5, vol: 0.1, filter: 700 }); },
  horn: (o, t, p) => { tone(o, t, { type: 'square', f: 392 * p, dur: 0.28, vol: 0.06, filter: 1600, hold: 0.18 }); tone(o, t, { type: 'square', f: 494 * p, dur: 0.28, vol: 0.05, filter: 1600, hold: 0.18 }); },
  brake: (o, t, p) => noise(o, t, { dur: 0.3, vol: 0.12, type: 'bandpass', f: 3400 * p, f2: 2600 * p, q: 8, attack: 0.02 }),
  gear_shift: (o, t, p) => { noise(o, t, { dur: 0.03, vol: 0.14, type: 'bandpass', f: 1600 * p, q: 4 }); tone(o, t + 0.03, { type: 'sawtooth', f: 90 * p, f2: 140 * p, dur: 0.2, vol: 0.07, filter: 800 }); },
  kart_boost: (o, t, p) => { noise(o, t, { dur: 0.6, vol: 0.2, type: 'bandpass', f: 500 * p, f2: 2600 * p, q: 1.4, attack: 0.02 }); tone(o, t, { type: 'sawtooth', f: 150 * p, f2: 420 * p, dur: 0.5, vol: 0.07, filter: 1800 }); arp(o, t, [12, 19, 24], { step: 0.05, type: 'triangle', vol: 0.06, dur: 0.15, p }); },
  kart_drift: (o, t, p) => noise(o, t, { dur: 0.45, vol: 0.1, type: 'bandpass', f: 2200 * p, f2: 1900 * p, q: 5, attack: 0.05 }),
  kart_spark: (o, t, p) => { for (let i = 0; i < 4; i++) noise(o, t + i * 0.04, { dur: 0.02, vol: 0.1, type: 'highpass', f: 5000 * p }); tone(o, t, { type: 'triangle', f: N(31) * p, dur: 0.12, vol: 0.06 }); },
  kart_mini_turbo: (o, t, p) => { tone(o, t, { type: 'square', f: N(19) * p, dur: 0.06, vol: 0.06, filter: 4000 }); tone(o, t + 0.06, { type: 'square', f: N(26) * p, dur: 0.1, vol: 0.06, filter: 4000 }); noise(o, t, { dur: 0.35, vol: 0.14, type: 'bandpass', f: 800 * p, f2: 2400, q: 1.5 }); },
  kart_item: (o, t, p) => { for (let i = 0; i < 6; i++) tone(o, t + i * 0.05, { type: 'square', f: N([12, 16, 19, 14, 17, 21][i]) * p, dur: 0.05, vol: 0.05, filter: 4000 }); },
  kart_item_get: (o, t, p) => { arp(o, t, [12, 19, 24, 28], { step: 0.05, type: 'triangle', vol: 0.11, dur: 0.15, p }); noise(o, t, { dur: 0.08, vol: 0.08, type: 'bandpass', f: 4000, q: 2 }); },
  kart_bump: (o, t, p) => { tone(o, t, { type: 'sine', f: 140 * p, f2: 70, dur: 0.15, vol: 0.22 }); noise(o, t, { dur: 0.08, vol: 0.16, type: 'bandpass', f: 700 * p, q: 1.5 }); },
  kart_spinout: (o, t, p) => { for (let i = 0; i < 4; i++) noise(o, t + i * 0.09, { dur: 0.08, vol: 0.12, type: 'bandpass', f: (2600 - i * 300) * p, q: 4 }); tone(o, t, { type: 'triangle', f: 900 * p, f2: 300 * p, dur: 0.4, vol: 0.06 }); },
  boost_pad: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 300 * p, f2: 1200 * p, dur: 0.25, vol: 0.07, filter: 3000 }); noise(o, t, { dur: 0.4, vol: 0.14, type: 'bandpass', f: 1000, f2: 3500, q: 1.2 }); },
  lap: (o, t, p) => arp(o, t, [12, 16, 19, 24, 28], { step: 0.06, type: 'square', vol: 0.07, dur: 0.12, p, filter: 4000 }),
  final_lap: (o, t, p) => { arp(o, t, [12, 12, 19, 19, 24], { step: 0.09, type: 'square', vol: 0.08, dur: 0.1, p, filter: 4000 }); tone(o, t + 0.45, { type: 'square', f: N(28) * p, dur: 0.5, vol: 0.07, vib: 5, filter: 4000 }); },
  countdown: (o, t, p) => tone(o, t, { type: 'square', f: N(12) * p, dur: 0.22, vol: 0.08, filter: 3000, hold: 0.12 }),
  countdown_go: (o, t, p) => { tone(o, t, { type: 'square', f: N(24) * p, dur: 0.6, vol: 0.09, filter: 3500, hold: 0.35 }); tone(o, t, { type: 'triangle', f: N(12) * p, dur: 0.6, vol: 0.08, hold: 0.35 }); },
  finish_line: (o, t, p) => { R.whistle(o, t, p); arp(o, t + 0.15, [12, 16, 19, 24, 19, 24], { step: 0.08, type: 'square', vol: 0.07, dur: 0.12, p, filter: 4000 }); },
  jet: (o, t, p) => { noise(o, t, { dur: 0.6, vol: 0.18, type: 'bandpass', f: 1200 * p, f2: 2400 * p, q: 0.8, attack: 0.1 }); tone(o, t, { type: 'sawtooth', f: 90 * p, f2: 140 * p, dur: 0.6, vol: 0.05, filter: 500, attack: 0.1 }); },
  splash_big: (o, t, p) => { noise(o, t, { dur: 0.8, vol: 0.32, type: 'bandpass', f: 1200 * p, f2: 300, q: 0.5 }); tone(o, t, { type: 'sine', f: 120 * p, f2: 60, dur: 0.3, vol: 0.2 }); for (let i = 0; i < 5; i++) tone(o, t + 0.2 + i * 0.08, { type: 'sine', f: (500 + i * 170) * p, f2: (1100 + i * 200) * p, dur: 0.06, vol: 0.05 }); },
  hover: (o, t, p) => { tone(o, t, { type: 'sine', f: 180 * p, f2: 200 * p, dur: 0.4, vol: 0.08, vib: 6, vibRate: 5, curve: 'lin' }); noise(o, t, { dur: 0.4, vol: 0.06, type: 'bandpass', f: 600 * p, q: 3, attack: 0.1 }); },
  rail_grind: (o, t, p) => { noise(o, t, { dur: 0.4, vol: 0.12, type: 'bandpass', f: 3200 * p, q: 6, attack: 0.02 }); tone(o, t, { type: 'sine', f: 1580 * p, dur: 0.4, vol: 0.03 }); },

  // ===================== W3-11 kits: battle / cards / home / rpg / challenge =====================
  battle_start: (o, t, p) => { for (let i = 0; i < 8; i++) tone(o, t + i * 0.035, { type: 'square', f: N(12 + i * 3) * p, dur: 0.05, vol: 0.06, filter: 4000 }); noise(o, t, { dur: 0.4, vol: 0.12, type: 'bandpass', f: 600, f2: 5000, q: 1.4 }); tone(o, t + 0.3, { type: 'sawtooth', f: N(0) * p, dur: 0.5, vol: 0.06, filter: 1800 }); },
  move_select: (o, t, p) => { tone(o, t, { type: 'square', f: N(19) * p, dur: 0.05, vol: 0.07, filter: 3500 }); tone(o, t + 0.05, { type: 'square', f: N(24) * p, dur: 0.07, vol: 0.07, filter: 3500 }); },
  super_hit: (o, t, p) => { R.crit(o, t, p); arp(o, t + 0.1, [24, 28, 31, 36], { step: 0.04, type: 'triangle', vol: 0.07, dur: 0.12, p }); },
  weak_hit: (o, t, p) => { tone(o, t, { type: 'triangle', f: 300 * p, f2: 200 * p, dur: 0.12, vol: 0.12 }); noise(o, t, { dur: 0.06, vol: 0.08, type: 'lowpass', f: 600 }); },
  faint: (o, t, p) => { tone(o, t, { type: 'triangle', f: N(12) * p, f2: N(-12) * p, dur: 0.8, vol: 0.12, curve: 'lin' }); tone(o, t + 0.1, { type: 'sine', f: N(7) * p, f2: N(-17) * p, dur: 0.8, vol: 0.06, curve: 'lin' }); },
  level_up: (o, t, p) => { arp(o, t, [12, 16, 19, 24, 28, 31, 36], { step: 0.06, type: 'square', vol: 0.06, dur: 0.12, p, filter: 4500 }); [24, 28, 31].forEach((n) => tone(o, t + 0.45, { type: 'triangle', f: N(n) * p, dur: 0.7, vol: 0.07, vib: 4 })); },
  capture_shake: (o, t, p) => { noise(o, t, { dur: 0.05, vol: 0.16, type: 'bandpass', f: 1200 * p, q: 3 }); tone(o, t, { type: 'triangle', f: 500 * p, f2: 420 * p, dur: 0.08, vol: 0.08 }); },
  capture_ok: (o, t, p) => { R.unlock(o, t, p); tone(o, t + 0.4, { type: 'triangle', f: N(31) * p, dur: 0.6, vol: 0.08, vib: 4 }); },
  stat_up: (o, t, p) => { for (let i = 0; i < 4; i++) tone(o, t + i * 0.06, { type: 'sine', f: N(12 + i * 4) * p, f2: N(14 + i * 4) * p, dur: 0.1, vol: 0.08 }); },
  stat_down: (o, t, p) => { for (let i = 0; i < 4; i++) tone(o, t + i * 0.06, { type: 'sine', f: N(24 - i * 4) * p, f2: N(22 - i * 4) * p, dur: 0.1, vol: 0.08 }); },
  card_flip: (o, t, p) => { noise(o, t, { dur: 0.07, vol: 0.14, type: 'bandpass', f: 2600 * p, f2: 4200 * p, q: 1.5, attack: 0.01 }); tone(o, t + 0.04, { type: 'sine', f: 700 * p, dur: 0.03, vol: 0.04 }); },
  card_draw: (o, t, p) => noise(o, t, { dur: 0.16, vol: 0.12, type: 'bandpass', f: 1800 * p, f2: 3400 * p, q: 1.2, attack: 0.04 }),
  card_shuffle: (o, t, p) => { for (let i = 0; i < 10; i++) noise(o, t + i * 0.035, { dur: 0.03, vol: 0.09, type: 'bandpass', f: (2400 + (i % 3) * 400) * p, q: 2 }); },
  card_play: (o, t, p) => { noise(o, t, { dur: 0.05, vol: 0.16, type: 'bandpass', f: 1600 * p, q: 1.5 }); tone(o, t, { type: 'sine', f: 220 * p, f2: 160 * p, dur: 0.08, vol: 0.12 }); },
  card_foil: (o, t, p) => { for (let i = 0; i < 7; i++) tone(o, t + i * 0.04, { type: 'sine', f: N(31 + [0, 4, 7, 12, 16, 19, 24][i]) * p, dur: 0.2, vol: 0.04 }); noise(o, t, { dur: 0.4, vol: 0.05, type: 'highpass', f: 7000, attack: 0.1 }); },
  pack_open: (o, t, p) => { noise(o, t, { dur: 0.35, vol: 0.18, type: 'bandpass', f: 2000 * p, f2: 5000 * p, q: 1, attack: 0.05 }); R.card_foil(o, t + 0.25, p); },
  furniture_place: (o, t, p) => { tone(o, t, { type: 'sine', f: 180 * p, f2: 110, dur: 0.12, vol: 0.2 }); noise(o, t, { dur: 0.05, vol: 0.1, type: 'bandpass', f: 800 * p, q: 2 }); tone(o, t + 0.05, { type: 'triangle', f: N(24) * p, dur: 0.1, vol: 0.05 }); },
  furniture_rotate: (o, t, p) => { noise(o, t, { dur: 0.12, vol: 0.08, type: 'bandpass', f: 700 * p, f2: 1000 * p, q: 3 }); },
  doorbell: (o, t, p) => { tone(o, t, { type: 'sine', f: N(16) * p, dur: 0.7, vol: 0.12 }); tone(o, t + 0.35, { type: 'sine', f: N(12) * p, dur: 0.9, vol: 0.12 }); },
  cash: (o, t, p) => { noise(o, t, { dur: 0.06, vol: 0.14, type: 'bandpass', f: 1800 * p, q: 2 }); R.bell(o, t + 0.06, p * 1.5); arp(o, t + 0.12, [28, 31], { step: 0.05, type: 'square', vol: 0.05, dur: 0.1, p, filter: 4500 }); },
  fish_bite: (o, t, p) => { R.splash(o, t, p * 1.4); tone(o, t, { type: 'square', f: 800 * p, dur: 0.06, vol: 0.06, filter: 3000 }); tone(o, t + 0.09, { type: 'square', f: 800 * p, dur: 0.06, vol: 0.06, filter: 3000 }); },
  fish_catch: (o, t, p) => { R.splash_big(o, t, p * 1.2); arp(o, t + 0.2, [12, 16, 19, 24, 28], { step: 0.06, type: 'triangle', vol: 0.11, dur: 0.2, p }); },
  reel: (o, t, p) => { for (let i = 0; i < 6; i++) noise(o, t + i * 0.03, { dur: 0.02, vol: 0.1, type: 'bandpass', f: 2600 * p, q: 5 }); },
  bug_catch: (o, t, p) => { noise(o, t, { dur: 0.15, vol: 0.14, type: 'bandpass', f: 1200 * p, f2: 3000, q: 1.2 }); arp(o, t + 0.1, [19, 24, 28], { step: 0.05, type: 'triangle', vol: 0.1, dur: 0.16, p }); },
  water_plant: (o, t, p) => { noise(o, t, { dur: 0.6, vol: 0.1, type: 'bandpass', f: 2500 * p, q: 0.8, attack: 0.1 }); for (let i = 0; i < 4; i++) tone(o, t + 0.1 + i * 0.12, { type: 'sine', f: (900 + i * 150) * p, f2: (1500 + i * 150) * p, dur: 0.05, vol: 0.04 }); },
  dig: (o, t, p) => { noise(o, t, { dur: 0.12, vol: 0.2, type: 'lowpass', f: 900 * p, f2: 300 }); tone(o, t, { type: 'sine', f: 150 * p, f2: 90, dur: 0.1, vol: 0.12 }); },
  quest_accept: (o, t, p) => { arp(o, t, [7, 12, 16], { step: 0.07, type: 'triangle', vol: 0.11, dur: 0.25, p }); R.ui_page(o, t, p); },
  quest_done: (o, t, p) => { arp(o, t, [12, 16, 19, 24], { step: 0.09, type: 'square', vol: 0.07, dur: 0.18, p, filter: 4000 }); [12, 16, 19, 24].forEach((n) => tone(o, t + 0.4, { type: 'triangle', f: N(n) * p, dur: 0.9, vol: 0.06, vib: 3 })); },
  talk: (o, t, p) => tone(o, t, { type: 'square', f: (520 + ((t * 997) % 1) * 120) * p, dur: 0.035, vol: 0.05, filter: 2400 }),
  item_get: (o, t, p) => { arp(o, t, [7, 11, 14, 19], { step: 0.07, type: 'triangle', vol: 0.12, dur: 0.18, p }); tone(o, t + 0.28, { type: 'triangle', f: N(24) * p, dur: 0.5, vol: 0.1, vib: 4 }); },
  chest_open: (o, t, p) => { noise(o, t, { dur: 0.3, vol: 0.1, type: 'bandpass', f: 400 * p, f2: 800 * p, q: 3 }); tone(o, t, { type: 'triangle', f: 130 * p, f2: 180 * p, dur: 0.3, vol: 0.1 }); arp(o, t + 0.3, [12, 16, 19, 24, 28], { step: 0.05, type: 'sine', vol: 0.1, dur: 0.3, p }); },
  shop_buy: (o, t, p) => R.ui_purchase(o, t, p),
  inn_rest: (o, t, p) => { [0, 4, 7, 12].forEach((n, i) => tone(o, t + i * 0.25, { type: 'sine', f: N(n + 12) * p, dur: 0.9, vol: 0.08, vib: 3 })); },
  map_open: (o, t, p) => { noise(o, t, { dur: 0.35, vol: 0.14, type: 'bandpass', f: 1500 * p, f2: 3500 * p, q: 0.9, attack: 0.08 }); tone(o, t + 0.2, { type: 'sine', f: N(19) * p, dur: 0.3, vol: 0.05 }); },
  medal_bronze: (o, t, p) => { arp(o, t, [7, 12, 16], { step: 0.08, type: 'triangle', vol: 0.12, dur: 0.3, p }); R.bell(o, t + 0.24, p * 0.75); },
  medal_silver: (o, t, p) => { arp(o, t, [7, 12, 16, 19], { step: 0.08, type: 'triangle', vol: 0.12, dur: 0.3, p }); R.bell(o, t + 0.32, p); },
  medal_gold: (o, t, p) => { arp(o, t, [7, 12, 16, 19, 24], { step: 0.08, type: 'square', vol: 0.07, dur: 0.25, p, filter: 4000 }); R.bell(o, t + 0.4, p * 1.26); [12, 16, 19].forEach((n) => tone(o, t + 0.4, { type: 'triangle', f: N(n + 12) * p, dur: 1.0, vol: 0.06, vib: 4 })); },
  medal_crown: (o, t, p) => { R.medal_gold(o, t, p); R.firework(o, t + 0.5, p); },
  slap: (o, t, p) => { noise(o, t, { dur: 0.045, vol: 0.32, type: 'bandpass', f: 1900 * p, f2: 900 * p, q: 0.9, attack: 0.001 }); noise(o, t + 0.008, { dur: 0.03, vol: 0.14, type: 'highpass', f: 3800, attack: 0.001 }); }, // an open hand, small and dry
  beat_tick: (o, t, p) => tone(o, t, { type: 'sine', f: 1600 * p, dur: 0.03, vol: 0.06, attack: 0.001 }),
  beat_tock: (o, t, p) => tone(o, t, { type: 'sine', f: 1100 * p, dur: 0.04, vol: 0.07, attack: 0.001 }),
  timer_tick: (o, t, p) => { noise(o, t, { dur: 0.015, vol: 0.12, type: 'bandpass', f: 4000 * p, q: 4 }); },
  timer_warn: (o, t, p) => { tone(o, t, { type: 'square', f: 988 * p, dur: 0.08, vol: 0.06, filter: 3000 }); tone(o, t + 0.12, { type: 'square', f: 988 * p, dur: 0.08, vol: 0.06, filter: 3000 }); },
  time_up: (o, t, p) => { tone(o, t, { type: 'square', f: 523 * p, dur: 0.6, vol: 0.07, filter: 2500, hold: 0.3 }); tone(o, t, { type: 'square', f: 554 * p, dur: 0.6, vol: 0.05, filter: 2500, hold: 0.3 }); },
  gem_ring: (o, t, p) => { tone(o, t, { type: 'sine', f: N(28) * p, dur: 0.25, vol: 0.09 }); tone(o, t, { type: 'sine', f: N(35) * p, dur: 0.2, vol: 0.04 }); noise(o, t, { dur: 0.1, vol: 0.05, type: 'highpass', f: 7000 }); },
  gem_ring_done: (o, t, p) => { arp(o, t, [24, 28, 31, 36, 40], { step: 0.05, type: 'sine', vol: 0.09, dur: 0.3, p }); R.star(o, t + 0.2, p); },
  retry: (o, t, p) => { tone(o, t, { type: 'triangle', f: 500 * p, f2: 900 * p, dur: 0.1, vol: 0.1 }); noise(o, t, { dur: 0.15, vol: 0.08, type: 'bandpass', f: 3000, f2: 1000, q: 1.5 }); },
  crusher: (o, t, p) => { tone(o, t, { type: 'sine', f: 90 * p, f2: 40, dur: 0.35, vol: 0.3 }); noise(o, t, { dur: 0.25, vol: 0.24, type: 'lowpass', f: 1200 * p, f2: 150 }); R.clang(o, t, p * 0.5); },
  saw: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 520 * p, dur: 0.35, vol: 0.05, vib: 20, vibRate: 30, filter: 3000 }); noise(o, t, { dur: 0.35, vol: 0.08, type: 'bandpass', f: 4000 * p, q: 3 }); },
  flip_panel: (o, t, p) => { noise(o, t, { dur: 0.1, vol: 0.12, type: 'bandpass', f: 1200 * p, f2: 2200 * p, q: 2 }); tone(o, t + 0.07, { type: 'square', f: 500 * p, dur: 0.04, vol: 0.06, filter: 2000 }); },
  laser_on: (o, t, p) => { tone(o, t, { type: 'sawtooth', f: 200 * p, f2: 600 * p, dur: 0.2, vol: 0.06, filter: 2400 }); tone(o, t + 0.15, { type: 'sine', f: 600 * p, dur: 0.3, vol: 0.04, vib: 10, vibRate: 20 }); },
  beat_block: (o, t, p) => { tone(o, t, { type: 'square', f: N(12) * p, dur: 0.05, vol: 0.06, filter: 2000 }); noise(o, t, { dur: 0.04, vol: 0.1, type: 'bandpass', f: 900 * p, q: 3 }); },
  secret: (o, t, p) => arp(o, t, [19, 18, 15, 9, 8, 16, 20, 24], { step: 0.09, type: 'triangle', vol: 0.1, dur: 0.2, p }),
  discover: (o, t, p) => { arp(o, t, [12, 19, 23, 26], { step: 0.11, type: 'sine', vol: 0.1, dur: 0.6, p }); noise(o, t, { dur: 0.6, vol: 0.05, type: 'highpass', f: 6000, attack: 0.2 }); },
};
export { R };

// old / alternative names -> recipe (each shares its recipe's rate budget)
export const SFX_ALIAS = {
  sword_swing: 'swing', sword: 'swing', hit: 'enemy_hit', block: 'shield_block', zap_hit: 'shock', electric: 'shock', ice: 'freeze', fireball: 'fire', spell: 'cast',
  click: 'ui_click', hover: 'ui_hover', back: 'ui_back', open: 'ui_open', close: 'ui_close', error: 'ui_error', confirm: 'ui_confirm', select: 'ui_select', place: 'ui_place', delete: 'ui_delete',
  undo: 'ui_undo', redo: 'ui_redo', save: 'ui_save', notify: 'ui_notify', purchase: 'ui_purchase', buy: 'ui_purchase', page: 'ui_page', tab: 'ui_tab', type: 'ui_type', start: 'ui_start',
  step: 'step_grass', footstep: 'step_grass', triple_jump: 'jump_triple', walljump: 'wall_kick', wall_jump: 'wall_kick', longjump: 'long_jump', climb: 'ladder', swim: 'water_stroke', grab: 'ledge_grab',
  boost: 'kart_boost', drift: 'kart_drift', item: 'kart_item', item_box: 'kart_item_get', bump: 'kart_bump', spinout: 'kart_spinout', go: 'countdown_go', beep: 'countdown', finish: 'finish_line',
  levelup: 'level_up', capture: 'capture_ok', flip: 'card_flip', draw: 'card_draw', shuffle: 'card_shuffle', foil: 'card_foil', register: 'cash', coin_bag: 'cash', bite: 'fish_bite', catch: 'fish_catch',
  quest: 'quest_accept', quest_complete: 'quest_done', dialogue: 'talk', chest: 'chest_open', treasure: 'chest_open', medal: 'medal_bronze', tick: 'timer_tick', gem: 'gem_ring', bonk: 'kart_bump',
  thunder: 'rumble', quake: 'rumble', teleport: 'warp', portal: 'warp', chime: 'bell', siren: 'alarm', smash: 'crash', mew: 'squeak',
};
// routed to the UI bus (the UI volume slider)
export const UI_SOUNDS = new Set(Object.keys(R).filter((k) => k.startsWith('ui_')).concat(['ui', 'blip', 'move_select', 'talk', 'card_flip', 'card_draw', 'card_shuffle', 'map_open']));
export const HEAVY = new Set(['cannon', 'explode', 'firework', 'pound', 'crumble', 'confetti', 'win', 'die', 'star', 'rocket', 'boss_roar', 'crash', 'rumble', 'splash_big', 'crusher', 'medal_crown', 'medal_gold', 'level_up', 'quest_done', 'battle_start', 'pack_open', 'fish_catch']);
export const PRIORITY = new Set(['hurt', 'die', 'win', 'oneup', 'key', 'star', 'checkpoint', 'powerup', 'jump', 'jump2', 'coin', 'countdown', 'countdown_go', 'lap', 'final_lap', 'finish_line', 'medal_bronze', 'medal_silver', 'medal_gold', 'medal_crown', 'level_up', 'quest_done', 'item_get', 'time_up']);
// docs / sound browser: names per category
export const SFX_GROUPS = (() => {
  const g = { ui: [], movement: [], combat: [], vehicles: [], kits: [], world: [] };
  const MOVE = /^(step_|jump|wall_kick|long_jump|dive|roll|spin|slide|skid|ladder|swim|ledge|glide|pole|breath|land|spring|bounce)/;
  const COMBAT = /^(sword|shield|parry|crit|enemy|boss|charge|arrow|poison|burn|shock|dodge|throw|shell|combo|swing|slash|clang|bow|laser|blast|reload|empty|cast|magic|zap|freeze|heal|hurt|die|shoot|fire|stomp|pound|kick|roar)/;
  const VEH = /^(engine|horn|brake|gear|kart|boost|lap|final|countdown|finish|jet|splash_big|hover|rail|thrust|gallop|neigh|rocket)/;
  const KIT = /^(battle|move_select|super|weak|faint|level|capture|stat|card|pack|furniture|doorbell|cash|fish|reel|bug|water_plant|dig|quest|talk|item_get|chest|shop|inn|map|medal|beat_|timer|time_up|gem|retry|crusher|saw|flip|laser_on|beat_block|secret|discover)/;
  for (const k of Object.keys(R)) {
    if (UI_SOUNDS.has(k) && k.startsWith('ui')) g.ui.push(k);
    else if (KIT.test(k)) g.kits.push(k);
    else if (VEH.test(k)) g.vehicles.push(k);
    else if (MOVE.test(k)) g.movement.push(k);
    else if (COMBAT.test(k)) g.combat.push(k);
    else g.world.push(k);
  }
  return g;
})();
