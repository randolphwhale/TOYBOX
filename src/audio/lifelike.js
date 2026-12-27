// Bowed, sung and squeezed sounds that must not sound like a machine: the violin, the cat, the kazoo and the rubber duck.
// A plain oscillator repeats one wave exactly, and the ear hears that as a robot. Here no two waves are alike: pitch and strength wander a
// little, breath or bow hair rides on every wave, and the sound passes through a body or a mouth with many resonances, so that each
// overtone comes and goes by itself as the pitch moves. instruments.js keeps the result as a recording and plays it.
//   A held one has a start and then a stretch that repeats without a seam (`loop`): everything that wanders in it has a whole number of turns.
const RATE = 44100, TAU = Math.PI * 2;
const dice = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const mix = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
const soft = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

// slow wandering between two speeds (Hz), about 1 at its strongest, that fits `n` samples a whole number of times
function wander(n, lo, hi, seed) {
  const r = dice(seed), d = new Float32Array(n), turns = n / RATE; let power = 0;
  for (let j = 0; j < 14; j++) {
    const k = Math.max(1, Math.round(turns * lo * (hi / lo) ** ((j + 0.5 + r() * 0.5) / 14))), a = k ** -0.5, at = r() * Math.PI; power += a * a / 2;
    for (let i = 0; i < n; i++) d[i] += a * Math.sin(TAU * k * i / n + at);
  }
  const s = 0.5 / Math.sqrt(power); for (let i = 0; i < n; i++) d[i] *= s; return d;
}
const grain = (n, seed) => { const r = dice(seed), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r(); return d; };
// the turning of the string or the vocal cords: phase 0..1 and speed per sample. cents(seconds, sample) is how far the pitch is from f.
function turning(f, start, n, cents, looped = true) {
  const total = start + n + (looped ? 1500 : 0), step = new Float32Array(total), phase = new Float32Array(total); let sum = 0;
  for (let i = 0; i < total; i++) { step[i] = f / RATE * 2 ** (cents(i / RATE, i) / 1200); if (i >= start && i < start + n) sum += step[i]; }
  const fit = looped ? Math.round(sum) / sum : 1; let p = 0;
  for (let i = 0; i < total; i++) { phase[i] = p; p += step[i] *= fit; p -= Math.floor(p); }
  return { total, step, phase };
}
// a falling ramp with its corner rounded, so that nothing folds back from above what can be heard
const ramp = (p, s) => { let y = 1 - 2 * p; if (p < s) { const x = p / s; y -= 1 - (2 * x - x * x); } else if (p > 1 - s) { const x = (p - 1) / s; y += (x + 1) ** 2; } return y; };
// resonances side by side: [Hz, sharpness, share], or for a moving mouth a function of the seconds that gives the list
function through(d, peaks, dry = 0) {
  const moving = typeof peaks === 'function', first = moving ? peaks(0) : peaks, out = new Float32Array(d.length);
  if (dry) for (let i = 0; i < d.length; i++) out[i] = d[i] * dry;
  for (let j = 0; j < first.length; j++) {
    let b = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0, g = 0;
    const set = ([hz, q, a]) => { const w = TAU * Math.min(hz, 18000) / RATE, al = Math.sin(w) / (2 * q); b = al / (1 + al); a1 = -2 * Math.cos(w) / (1 + al); a2 = (1 - al) / (1 + al); g = a; };
    set(first[j]);
    for (let i = 0; i < d.length; i++) {
      if (moving && i % 32 === 0) set(peaks(i / RATE)[j]);
      const x = d[i], y = b * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += g * y;
    }
  }
  return out;
}
const lowpass = (d, f) => { const k = 1 - Math.exp(-TAU * f / RATE); let y = 0; for (let i = 0; i < d.length; i++) d[i] = y += (d[i] - y) * k; return d; };
const highpass = (d, f) => { const k = 1 - Math.exp(-TAU * f / RATE); let y = 0; for (let i = 0; i < d.length; i++) { y += (d[i] - y) * k; d[i] -= y; } return d; };
const held = (d, start, n) => { d.loop = [start / RATE, (start + n) / RATE]; return d; };

// The wood: the air inside (275), the two big bendings of the box (460, 540), then a crowd, thickest where the bridge sings (2500 to 3200).
const WOOD = [[275, 9, 0.9], [405, 16, 0.35], [460, 18, 1], [540, 18, 1.15], [700, 16, 0.6], [830, 18, 0.7], [985, 18, 0.55], [1140, 18, 0.65], [1330, 18, 0.5], [1560, 18, 0.6], [1790, 18, 0.55], [2050, 16, 0.75], [2320, 14, 1], [2620, 12, 1.2], [2950, 12, 1.15], [3300, 12, 0.8], [3750, 12, 0.5], [4300, 12, 0.32], [5000, 10, 0.2], [6100, 8, 0.12]]
  .map(([f, q, a], i) => [f, q, i % 2 ? -a : a]);
export function violin(f) {
  const start = Math.round(1.1 * RATE), n = Math.round(2.7 * RATE), drift = wander(n, 0.4, 3, 5), shake = wander(n, 9, 45, 6), hand = wander(n, 0.4, 1.5, 7), press = wander(n, 0.5, 7, 8), hair = grain(n, 9);
  const turns = 15 / n; // the left hand rocks 15 times in the stretch that repeats: 5.6 a second, never quite evenly
  const { total, step, phase } = turning(f, start, n, (s, i) => { const j = i % n; return -22 * Math.exp(-s / 0.022) + 3.5 * drift[j] + 2.2 * shake[j] + soft((s - 0.2) / 0.5) * 17 * (1 + 0.3 * hand[j]) * (Math.sin(TAU * (i * turns) + 0.9 * hand[j]) - 0.25); });
  const d = new Float32Array(total); let lo = 0;
  for (let i = 0; i < total; i++) {
    const j = i % n, s = i / RATE, p = phase[i], catching = Math.exp(-s / 0.045); // the bow bites, then draws
    lo += (hair[j] - lo) * 0.5;
    const slip = p < 0.16 ? 1 : 0.22; // the hair hisses most as the string slips back
    d[i] = (ramp(p, step[i]) + (hair[j] - lo * 0.6) * slip * (0.16 + 0.7 * catching)) * soft(s / 0.055) * (0.86 + 0.14 * soft(s / 0.7)) * (1 + 0.09 * press[j]);
  }
  // the string itself is duller at the first touch
  const bright = lowpass(d.slice(), 5200), dull = lowpass(d.slice(), 1500); for (let i = 0; i < total; i++) d[i] = mix(dull[i], bright[i], 0.25 + i / RATE / 0.09);
  return held(highpass(through(d, WOOD, 0.2), 150), start, n);
}

// vocal cords: a pulse with a soft opening and a quick close, and breath while they are open
function cords(f, start, n, cents, { breath = 0.1, seed = 21, rough = 0.05, looped = true }) {
  const rub = wander(n, 12, 60, seed), air = grain(n, seed + 1), { total, step, phase } = turning(f, start, n, cents, looped), d = new Float32Array(total); let lo = 0;
  for (let i = 0; i < total; i++) { const j = i % n, p = phase[i]; lo += (air[j] - lo) * 0.45; d[i] = (ramp(p, step[i]) * 0.8 + 0.35 * Math.sin(TAU * p)) * (1 + rough * rub[j]) + (air[j] - lo) * breath * (p > 0.35 ? 1.3 : 0.4); }
  return d;
}
const mouth = (from, to, k) => from.map((r, i) => r.map((x, j) => (j === 2 ? mix(x, to[i][j], k) : x * (to[i][j] / x) ** Math.max(0, Math.min(1, k)))));
// "Meow", as the cats of the internet say it: a closed mouth, a wide open whine through the nose, and lips that come together again. It
// leans up into the note, holds it, and droops as if disappointed. The whole word fits the note, however short, so each length has its own.
const M = [[420, 4, 1], [1500, 6, 0.1], [2900, 7, 0.1], [4500, 7, 0.04]], EE = [[620, 4, 0.8], [2500, 7, 0.75], [3700, 8, 0.4], [5600, 8, 0.14]],
  AH = [[1320, 3, 1], [2250, 5, 0.85], [3900, 7, 0.45], [6000, 7, 0.16]], OW = [[760, 3.5, 1], [1250, 4, 0.55], [3500, 7, 0.1], [5200, 7, 0.03]];
export function cat(f, secs) {
  const n = Math.round(secs * RATE), drift = wander(n, 1, 6, 31), shake = wander(n, 14, 60, 32), k = Math.min(1, secs / 0.55); // k: a short word is said faster
  const lips = 0.045 * k + 0.01, open = lips + 0.13 * k + 0.02, shut = secs * 0.6, whine = (s) => soft((s - open) / 0.2) * soft((secs * 0.72 - s) / 0.15);
  const d = cords(f, 0, n, (s, i) => -330 * (1 - soft(s / (open * 0.8))) + 28 * Math.exp(-(((s - open) / 0.06) ** 2)) - 520 * soft((s - secs * 0.66) / (secs * 0.4)) ** 1.4
    + 9 + 6 * drift[i] + 6 * shake[i] + 24 * whine(s) * Math.sin(TAU * 6.4 * s + drift[i]), { breath: 0.13, seed: 33, rough: 0.16, looped: false });
  // a rasp: every other wave a little weaker, most as the voice gives out
  let half = 0; for (let i = 0; i < n; i++) { half += f / RATE / 2; const u = i / n; d[i] *= 1 + (0.1 + 0.3 * soft((u - 0.6) / 0.3)) * Math.sin(TAU * half) * (0.6 + 0.4 * drift[i]); }
  const out = through(d, (s) => (s < lips ? M : s < open ? mouth(s < lips + 0.012 ? M : EE, s < lips + 0.012 ? EE : AH, s < lips + 0.012 ? (s - lips) / 0.012 : soft((s - lips - 0.012) / (open - lips - 0.012))) : mouth(AH, OW, soft((s - shut) / (secs * 0.36)))), 0.05);
  const nose = through(out, [[1050, 6, 0.35], [2900, 3, 0.5]], 0.8);
  for (let i = 0; i < n; i++) { const s = i / RATE; nose[i] = Math.tanh(nose[i] * 1.3) * soft(s / 0.012) * (0.55 + 0.45 * soft((s - lips) / 0.03)) * (1 - 0.6 * soft((s - secs * 0.55) / (secs * 0.4))) * soft((secs - s) / (0.1 * k + 0.03)); }
  return highpass(nose, 260);
}
// A person humming "doo" into a tin tube: the skin on top slaps, always on one side, and never twice the same way.
export function kazoo(f) {
  const start = Math.round(0.7 * RATE), n = Math.round(2.2 * RATE), drift = wander(n, 0.5, 5, 41), shake = wander(n, 8, 50, 42), slap = wander(n, 20, 160, 43), fizz = grain(n, 44), turns = 12 / n;
  const d = cords(f, start, n, (s, i) => { const j = i % n; return -150 * Math.exp(-s / 0.028) + 4 + 7 * drift[j] + 5 * shake[j] + 20 * soft((s - 0.25) / 0.35) * (1 + 0.4 * drift[j]) * Math.sin(TAU * i * turns + drift[j]); }, { breath: 0.06, seed: 45, rough: 0.12 });
  const hum = through(d, (s) => mouth([[300, 3, 1], [1700, 5, 0.3], [2600, 6, 0.1]], [[480, 2.5, 1], [1050, 4, 0.7], [2500, 6, 0.2]], s / 0.07), 0.15);
  for (let i = 0; i < hum.length; i++) { const j = i % n, x = hum[i] * 2.6, over = Math.max(0, x - 0.25 - 0.06 * slap[j]); hum[i] = (Math.tanh(x * 0.8) * 0.4 + Math.tanh(over * 5) * (1 + 0.14 * slap[j]) + Math.min(1, over) * fizz[j] * 0.16) * soft(i / RATE / 0.018); }
  return held(highpass(through(hum, [[640, 2, 0.5], [1250, 2.5, 0.9], [2450, 3, 1], [3900, 3, 0.55], [6000, 2, 0.2]], 0.22), 220), start, n);
}
// A squeeze and a letting go: the reed chokes, catches, whistles with a lot of air, and draws breath again a little higher.
export function duck(f) {
  const n = Math.round(0.42 * RATE), wob = wander(n, 18, 110, 51), out = new Float32Array(n);
  const puff = (at, len, k, level, curve, seed) => {
    const m = Math.round(len * RATE), d = cords(f * k, 0, m, (s, i) => curve(s / len) + 9 + 20 * wob[i], { breath: 0.42, seed, rough: 0.35, looped: false }), a = Math.round(at * RATE);
    for (let i = 0; i < m; i++) { const u = i / m; d[i] = Math.tanh(d[i] * 1.5) * soft(u * len / 0.007) * soft((1 - u) / 0.3) * (1 + 0.25 * wob[(i * 2) % n]) * level; }
    const w = through(d, [[950, 2, 0.5], [1750, 3, 1], [2900, 3, 0.8], [4600, 3, 0.45]], 0.35); for (let i = 0; i < m && i + a < n; i++) out[i + a] += w[i];
  };
  puff(0, 0.21, 1, 1, (u) => -700 * Math.exp(-u / 0.035) + 60 * Math.exp(-(((u - 0.2) / 0.09) ** 2)) - 420 * soft((u - 0.72) / 0.28), 52);
  puff(0.265, 0.1, 1.5, 0.3, (u) => -300 + 500 * u, 53);
  return highpass(out, 250);
}
