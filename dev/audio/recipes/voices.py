from takes import *
import parselmouth, pyworld

def contour(x, lo, hi):
  """pitch at every sample, with the gaps filled in"""
  p = parselmouth.Sound(x, SR).to_pitch(0.005, lo, hi); f = p.selected_array['frequency']; on = f > 0
  return np.interp(np.arange(len(x)) / SR, p.xs()[on], f[on])

# ---- choir: one take of a crowd of people singing "ahh" on F, women an octave above the men. A second stretch of the same singing is laid over the first,
# so the room is fuller. Moved to other notes with the shape of the mouths kept, so nobody turns into a giant or a mouse.
def moved(x, k, mouth):
  r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'rubberband=pitch={k / mouth}:formant=preserved:window=long,asetrate={int(SR * mouth)},aresample={SR},atempo={1 / mouth}', '-f', 'f32le', '-'], input=x.astype(np.float32).tobytes(), check=True, capture_output=True)
  return np.frombuffer(r.stdout, np.float32).astype(float)
@recipe('choir', {763910: ('ShangusBurger', 11744683, 'a crowd singing an "Ahh" near F')})
def choir(out):
  x = load(763910, 1.75, 5.3); f = 2 * pitch(x) if pitch(x) < 250 else pitch(x)
  for semis in (-14, -9, -5, 0, 5, 10):
    k = 2 ** (semis / 12); y = rumble_off(moved(x, k, 2 ** (semis / 12 * 0.18)), 90); late = int(2.05 * SR)
    y = y[:-late] + 0.7 * y[late:]; y = y[:int(3.1 * SR)]; e = np.minimum(1, np.arange(len(y)) / (0.045 * SR)); y = y * np.sin(e * np.pi / 2) ** 2
    y, a, b, s = loop(y, (0.35, 0.9), (2.3, 2.95), 1.5, 0.12); out.put(y, f * k, (a, b), '128k')

# ---- cat: a person saying "meow" as a cat would, sung on the note. The voice is taken apart into pitch, mouth and breath, given the pitch of the note with a
# little slide and a wobble, and a time for each letter: m, ee and ow keep theirs, the a carries the note.
LETTERS = [(0.095, 0.165), (0.165, 0.30), (0.30, 0.41), (0.41, 0.86), (0.86, 1.0)]  # m, ee, the way to a, a, ow
def sung(secs, hz, mouth):
  x = load(840344, 0.5, 1.12); f, t = pyworld.harvest(x, SR, f0_floor=150, f0_ceil=600, frame_period=2.5); f = pyworld.stonemask(x, f, t, SR); sp = pyworld.cheaptrick(x, f, t, SR); ap = pyworld.d4c(x, f, t, SR)
  own = [min(0.065, secs * 0.18), secs * 0.2 if secs < 0.6 else 0.12 + (secs - 0.6) * 0.06, min(0.1, secs * 0.16)]; ow = min(0.24, secs * 0.24); parts = [*own, secs - sum(own) - ow, ow]
  at = np.concatenate([[0], np.cumsum(parts)]); src = [LETTERS[0][0], *[b for _, b in LETTERS]]; when = np.arange(0, secs, 0.0025); i = np.interp(when, at, src) / 0.0025
  lo = np.clip(i.astype(int), 0, len(f) - 2); mix = (i - lo)[:, None]; m = np.exp(np.log(sp[lo] + 1e-16) * (1 - mix) + np.log(sp[lo + 1] + 1e-16) * mix); a = ap[lo] * (1 - mix) + ap[lo + 1] * mix
  bins = np.arange(m.shape[1]); m = np.array([np.interp(bins / mouth, bins, r) for r in m]); a = np.array([np.interp(bins / mouth, bins, r) for r in a])
  up = np.clip(when / 0.07, 0, 1); cents = -170 * (1 - up) ** 2 - 110 * np.clip((when - (secs - ow * 0.7)) / (ow * 0.7), 0, 1) ** 1.6 + 28 * np.sin(2 * np.pi * 6.2 * when) * np.clip((when - 0.28) / 0.25, 0, 1)
  y = pyworld.synthesize(hz * 2 ** (cents / 1200), np.ascontiguousarray(m), np.ascontiguousarray(np.clip(a, 0, 1)), SR, 2.5)
  n = len(y); p = np.arange(n) / n; body = level(y, 1323); y = y * (body.max() / np.maximum(body, body.max() * 0.15)) ** 0.6  # an even voice, as on a record
  gain = np.interp(np.arange(n) / SR, [0, 0.012, at[1], at[1] + 0.03, secs - ow * 0.6, secs - 0.01, secs], [0, 0.6, 0.75, 1, 0.9, 0.12, 0]); return rumble_off(y * gain, 120)
@recipe('cat', {840344: ('Imp_sounds', 18292866, 'a person doing a cat')})
def cat(out):
  for hz in (370, 523, 740):
    for secs in (0.2, 0.38, 0.75, 1.5): out.put(sung(secs, hz, 1.16), hz, rate='128k', secs=secs)

# ---- rubber duck: one long squeak of a real one. Its slide is ironed flat so that it holds a note, and it goes on for as long as it is squeezed. The
# last take is the small squeak of letting go.
def flat(x, f, hz):
  t, out = 0.0, []
  while t < len(x) - 2: out.append(t); t += hz / f[int(t)]
  return np.interp(np.array(out), np.arange(len(x)), x)
def squeeze(x, cents, secs):
  """slides up into the note"""
  n = np.arange(len(x)); k = 2 ** (-cents / 1200 * np.clip(1 - n / (secs * SR), 0, 1) ** 1.5); return np.interp(np.cumsum(k), n, x)
def tuneful(x, hz):
  """a toy's squeak is nearly all third overtone, which the ear cannot place in a tune: bring its own ground note forward"""
  F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); have = [abs(F[(f > h * hz - 90) & (f < h * hz + 90)]).max() for h in range(1, 9)]
  want = [1, 0.62, 0.75, 0.32, 0.26, 0.14, 0.1, 0.07]; gain = np.interp(f / hz, range(1, 9), np.array(want) / have); return np.fft.irfft(F * gain * have[0], len(x))
@recipe('rubber_duck', {350917: ('csaszi', 1147184, 'rubber duck')})
def rubber_duck(out):
  x = load(350917, 4.5, 1.6); f = contour(x, 700, 1900); y = trim(rumble_off(flat(x, f, 1318.5), 500), 0.1, 0.1)
  e = level(y, 2205); y = y * (np.median(e) / np.maximum(e, np.median(e) * 0.25)) ** 0.85; y[:300] *= np.linspace(0, 1, 300); y = squeeze(tuneful(y, 1318.5), 500, 0.07); t = len(y) / SR
  z, a, b, s = loop(y, (0.2, 0.45), (t * 0.65, t - 0.08), 0.5, 0.05); print(t, s); out.put(z, 1318.5, (a, b), '128k')
  x = load(350917, 1.65, 0.35); f = contour(x, 700, 1900); y = trim(rumble_off(flat(x, f, 1318.5), 500), 0.1, 0.1)[:int(0.11 * SR)]; y *= np.sin(np.linspace(0, np.pi, len(y)) ** 0.8 / np.pi ** 0.8 * np.pi) ; out.put(squeeze(tuneful(y, 1318.5), 300, 0.05), 1318.5, rate='128k', off=0.3)
