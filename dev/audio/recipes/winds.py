from takes import *

# ---- tools for sounds that are held by breath, steam or bellows
def around(x, f, cents=80):
  """mean pitch in Hz, looked for only near the note f (so that a deep pipe or a strong octave cannot mislead it)"""
  return float(np.exp(np.mean(np.log(path(x, f, cents)[1]))))
def path(x, f, cents=80):
  w, at, out = 2048, [], []; h = np.hanning(2 * w); lo, hi = int(SR / f / 2 ** (cents / 1200)) - 1, int(SR / f * 2 ** (cents / 1200)) + 3
  for a in range(0, len(x) - 2 * w, 882):
    r = np.fft.irfft(abs(np.fft.rfft(x[a:a + 2 * w] * h, 8 * w)) ** 2)[lo:hi]; k = int(np.argmax(r))
    if 0 < k < len(r) - 1: at.append(a + w); out.append(SR / (lo + k + 0.5 * (r[k - 1] - r[k + 1]) / (r[k - 1] - 2 * r[k] + r[k + 1])))
  return np.array(at), np.array(out)
def speed(x, rate):
  """plays x at another speed. rate: a number, or one for every sample of x"""
  n = len(x); X = np.fft.rfft(x); up = np.fft.irfft(np.r_[X, np.zeros(2 * n + 1 - len(X))], 4 * n) * 4
  at = np.cumsum(np.full(int(n / rate), rate)) - rate if np.isscalar(rate) else np.r_[0, np.cumsum(rate)[:-1]]
  return np.interp(at[at < n - 1] * 4, np.arange(4 * n), up)
def in_tune(x, f, secs=0.36):
  """brings a player's slow straying back to the note f, and leaves the vibrato"""
  at, hz = path(x, f, 110); grid = np.arange(0, len(x), 441); c = np.interp(grid, at, np.log(hz / f)); n = int(secs * 50); w = np.hanning(2 * n + 3)[1:-1]; c = np.convolve(np.pad(c, n, 'edge'), w / w.sum(), 'valid')
  return speed(x, np.exp(-np.interp(np.arange(len(x)), grid, c)))
def even(x, secs=0.2, floor=0.3):
  """takes slow swells and sags out of the loudness"""
  n = int(secs * SR); p = np.pad(x, n, 'reflect'); w = np.hanning(2 * n + 1); size = len(p) + 2 * n; e = np.sqrt(np.maximum(np.fft.irfft(np.fft.rfft(p * p, size) * np.fft.rfft(w / w.sum(), size), size)[2 * n:2 * n + len(x)], 0))
  return x / np.maximum(e, floor * np.median(e))
def longer(x, secs, first, seed=1, w=0.05):
  """goes on with pieces of itself (from after `first` seconds), out of order, each joined where the wave matches: a short note becomes a long one, and its hiss never repeats in step"""
  rnd = np.random.default_rng(seed); w = int(w * SR); a = int(first * SR); y = x[:-300].copy(); k = np.sin(np.linspace(0, np.pi / 2, w)) ** 2; src = x[a:-300]; least = min(int(0.2 * SR), len(src) // 3); recent = -1
  while len(y) < secs * SR:
    s = y[-w:]; hi = len(src) - w - least; n = 2 * len(src); c = np.fft.irfft(np.fft.rfft(src, n) * np.conj(np.fft.rfft(s, n)), n)[:hi]; p = np.cumsum(np.r_[0, src * src]); c = c / np.sqrt((p[w:w + hi] - p[:hi]) * (s * s).sum() + 1e-12)
    if recent >= 0: c[max(0, recent - 1500):recent + 1500] = -1
    good = np.nonzero(c > c.max() - 0.03)[0]; b = int(rnd.choice(good)); recent = b; m = min(len(src) - b, w + least + int(rnd.integers(0, SR // 5)))
    y[-w:] = s * (1 - k) + src[b:b + w] * k; y = np.r_[y, src[b + w:b + m]]
  return y
def pure(x, f, db, **how):
  at, hz = path(x, f, 110); return cleaner(x, np.interp(np.arange(len(x)), at, hz), f, db, **how)
def onset(x, on=0.3, rise=0.025):
  """begins where the note has reached `on` of its loudness, and fades in over `rise` seconds"""
  e = level(x, 1323); a = int(np.nonzero(e > on * np.median(e[e > e.max() * 0.3]))[0][0]); a = max(0, a - int(rise * SR * 0.6)); x = x[a:].copy(); n = int(rise * SR); x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2; return x
def held(out, x, f, first=(0.3, 0.6), last=(1.3, 1.95), least=1.0, fade=0.07, rate='128k'):
  y, a, b, s = loop(x, first, last, least, fade); w = int(fade * SR); k = np.linspace(0, np.pi / 2, w); p, q = x[b - w:b], x[a - w:a]
  y[b - w:b] /= np.sqrt(np.cos(k) ** 4 + np.sin(k) ** 4 + 2 * (np.cos(k) * np.sin(k)) ** 2 * max(0, (p * q).sum() / np.sqrt((p * p).sum() * (q * q).sum())))  # where the two ends differ, their blend must not sag
  hz = around(y[int(0.08 * SR):b], f); print(f'   match {s:.3f}, {1200 * np.log2(hz / f):+.0f} cents from the note'); out.put(y, hz, (a, b), rate)
def blown(out, n, f, at=0, secs=2.6, on=0.3, rise=0.025, low=0.6, smooth=0.2, **how):
  held(out, in_tune(even(onset(rumble_off(load(n, at, secs), f * low), on, rise), smooth), f), f, **how)

VSCO = lambda what: ('sgossner', 2475994, what)
NOTE = lambda m: 440 * 2 ** ((m - 69) / 12)

FLUTE = {373292: 60, 373297: 64, 373289: 69, 373293: 72, 373298: 76, 373290: 81, 373300: 88}
@recipe('flute', {n: VSCO(f'Concert flute, vibrato, {["C4", "E4", "A4", "C5", "E5", "A5", "E6"][i]}') for i, n in enumerate(FLUTE)})
def flute(out):
  for n, m in FLUTE.items(): blown(out, n, NOTE(m), secs=3, on=0.45)

# a real ney. All from one recording, by one player: where each note is held (seconds, how long), and its pitch
NEY = [(224.35, 2.6, 219.2), (221.36, 1.85, 259.4), (101.4, 3.0, 437), (106.3, 3.2, 510), (62.35, 2.6, 681), (178.02, 2.4, 778)]
@recipe('ney', {440815: ('avnonsen', 9068944, 'Ney (reed flute), played at home')})
def ney(out):
  for at, secs, f in NEY: held(out, pure(longer(in_tune(even(onset(rumble_off(load(440815, at, secs), f * 0.6), 0.3, 0.03), 0.12), f), 2.6, 0.3), f, 12), f, fade=0.1)

OCARINA = [(21.55, 263), (30.3, 526), (44.25, 643), (38.98, 1038), (48.95, 1308)]
@recipe('ocarina', {840411: ('drummy', 1089681, 'instrument_sounds: ocarina')})
def ocarina(out):
  for at, f in OCARINA: blown(out, 840411, f, at, 3.4, smooth=0.12)

# somebody whistling: from, how long, pitch, how many semitones to move it (keeping its breath and its pace, so the low notes are not a slowed-down recording)
WHISTLE = [(0.2, 2.6, 1568.8, -17), (0.2, 2.6, 1568.8, -12), (16.9, 2.6, 1568.5, -7), (0.2, 2.6, 1568.8, -3), (0.2, 2.6, 1568.8, 0), (9.5, 2.6, 1878, 0)]
@recipe('whistle', {797587: ('Vrymaa', 13973196, 'Whistle - Sustain tonal')})
def whistle(out):
  for at, secs, f, move in WHISTLE:
    x = rumble_off(load(797587, at, secs), f * 0.7); k = 2 ** (move / 12)
    if move: x = speed(stretch(x, k), k)
    x = pure(in_tune(even(onset(x, 0.4), 0.12), f * k), f * k, 14); t = np.arange(len(x)) / SR; x = speed(x, 2 ** (22 * np.sin(2 * np.pi * 5.4 * (t - 0.2)) * np.clip((t - 0.2) / 0.3, 0, 1) / 1200))  # with the light vibrato of someone whistling a tune
    held(out, x, f * k, fade=0.09)

# a section: two trumpets, a horn and a trombone play every note together, each a hair late or sharp, as people do. (number, its own note, loudness)
TPT, HORN, BONE = 1.0, 0.8, 0.9
BRASS = {48: [(374181, 53, TPT * 0.5), (374984, 48, 1), (373265, 50, HORN), (375016, 50, BONE)], 53: [(374181, 53, TPT * 0.8), (374160, 53, TPT * 0.4), (373266, 53, HORN), (375040, 53, BONE)], 58: [(374175, 57, TPT), (374154, 57, 0.6), (373261, 57, HORN), (374992, 60, BONE)],
  62: [(374179, 63, TPT), (374158, 63, 0.6), (373263, 60, HORN), (375024, 62, BONE)], 67: [(374184, 67, TPT), (374162, 67, 0.6), (373263, 60, HORN * 0.6), (375071, 67, BONE)], 72: [(374180, 74, TPT), (374153, 70, 0.7), (373248, 74, HORN), (375071, 67, BONE * 0.7)], 79: [(374183, 77, TPT), (374161, 77, 0.8), (373250, 77, HORN)]}
WHO = lambda n: 'Trumpet' if 374143 <= n <= 374184 else 'French horn' if n < 373300 else 'Trombone'
@recipe('brass', {n: VSCO(f'{WHO(n)}, {["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][m % 12]}{m // 12 - 1}') for s in BRASS.values() for n, m, _ in s})
def brass(out):
  for m, players in BRASS.items():
    mix = np.zeros(int(2.7 * SR))
    for i, (n, own, loud) in enumerate(players):
      x = onset(rumble_off(load(n, 0, 3.6), NOTE(own) * 0.6), 0.16, 0.012); x = speed(x, NOTE(m) / around(x[4000:SR * 2], NOTE(own)) * 2 ** ([0, 4, -3, 2][i] / 1200)); x = even(x, 0.7, 0.6)
      late = int([0, 0.009, 0.014, 0.005][i] * SR); x = x[:len(mix) - late]; mix[late:late + len(x)] += x * loud
    held(out, even(mix, 0.3), NOTE(m), fade=0.14)

TUBA = {374249: 34, 374261: 39, 374259: 46, 374262: 50, 374264: 53, 374260: 58}
@recipe('tuba', {n: VSCO(f'Tuba, {t}') for n, t in zip(TUBA, ['A#1', 'D#2', 'A#2', 'D3', 'F3', 'A#3'])})
def tuba(out):
  for n, m in TUBA.items(): blown(out, n, NOTE(m), secs=3.2, on=0.4, fade=0.09)

ORGAN = {373674: 36, 373678: 48, 373681: 57, 373683: 63, 373686: 72, 373689: 81, 373691: 87}
@recipe('organ', {n: VSCO(f'Church organ, loud, {t}') for n, t in zip(ORGAN, ['C2', 'C3', 'A3', 'D#4', 'C5', 'A5', 'D#6'])})
def organ(out):
  for n, m in ORGAN.items(): blown(out, n, NOTE(m), at=0.0, secs=3.4, on=0.4, low=0.35, smooth=0.2, fade=0.09)

ACCORDION = {560817: 48, 560812: 55, 560854: 62, 560831: 67, 560807: 72, 560847: 76, 560844: 81}
@recipe('accordion', {n: ('Miles_Thompson', 12390108, f'Cellini accordion, {t}') for n, t in zip(ACCORDION, ['C3', 'G3', 'D4', 'G4', 'C5', 'E5', 'A5'])})
def accordion(out):
  for n, m in ACCORDION.items():
    x = onset(rumble_off(load(n), NOTE(m) * 0.35), 0.4, 0.015); e = level(x, 2205); x = x[:np.nonzero(e > 0.75 * np.median(e))[0][-1] - 1500]; x = longer(even(x, 0.35), 3, 0.2)
    beat = 3.2 * (NOTE(m) / 262) ** 0.4; y = speed(x, 1 + beat / NOTE(m)); k = min(len(x), len(y)); held(out, x[:k] + 0.45 * y[:k], NOTE(m), last=(1.4, 2.0))  # the second row of reeds, tuned a shade sharp: the accordion's shimmer

# the steam calliope of the river boat Natchez, whistle by whistle, before the tune begins: from, to, pitch
CALLIOPE = [(40.86, 41.6, 271.1), (44.72, 45.4, 396), (52.15, 52.83, 519), (53.55, 53.97, 588), (55.43, 55.77, 693), (56.6, 56.95, 808), (63.36, 63.98, 1440)]
@recipe('calliope', {141623: ('moebiusbean', 1085560, "Steamboat Natchez's calliope")})
def calliope(out):
  """The whistles leak so much steam that a tune drowns in it, so the steam is nearly shut off, and each sounds with its octave, as on a fairground organ"""
  for a, b, f in CALLIOPE:
    x = rumble_off(load(141623, a, b - a), f * 0.7); x = longer(in_tune(even(onset(x, 0.35, 0.02), 0.07), f), 5.6, 0.08, w=0.04); x = pure(x, f, 30, width=16)
    up = speed(x, 2); x = x[:len(up)] + 0.4 * np.r_[np.zeros(300), up[:-300]]; held(out, x, f, fade=0.08)
