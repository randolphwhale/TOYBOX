#!/usr/bin/env python3
"""Makes src/audio/recordings.js: the real recordings behind the violin, cat, kazoo and rubber duck.
   python3 dev/audio/recordings.py CACHE_DIR      (needs numpy, and ffmpeg with librubberband; fetches what CACHE_DIR lacks)
Every source is Creative Commons 0 on freesound.org: SOURCES below, page https://freesound.org/s/<number>/ . Only CC0 may be added.
Each take is trimmed, tuned (its pitch is measured and written beside it), levelled and stored as a small MP3 inside a module, so the
offline page works too. A held take gets a stretch that repeats: the two ends are chosen where the wave matches itself, and blended."""
import base64, json, os, subprocess, sys
import numpy as np
SR = 44100
SOURCES = {  # number: (who, uploader's number, what)
  373774: ('Samulis', 2475994, 'Solo violin, G3'), 373767: ('Samulis', 2475994, 'Solo violin, C4'), 373771: ('Samulis', 2475994, 'Solo violin, E4'),
  373764: ('Samulis', 2475994, 'Solo violin, A4'), 373768: ('Samulis', 2475994, 'Solo violin, C5'), 373772: ('Samulis', 2475994, 'Solo violin, E5'),
  373776: ('Samulis', 2475994, 'Solo violin, G5'), 373769: ('Samulis', 2475994, 'Solo violin, C6'), 373773: ('Samulis', 2475994, 'Solo violin, E6'),
  373766: ('Samulis', 2475994, 'Solo violin, A6'),
  857483: ('SlayJay_Sounds', 13315972, 'Kazoo_scales-n-arpeg'), 706453: ('Sadiquecat', 5287430, 'Plastic Kazoo Random Notes'),
  333916: ('lextrack', 4930786, 'Cat Meowing'), 262314: ('steffcaffrey', 1844073, 'Cat Meow3'), 853407: ('CAT-FOX_ALEX', 17675683, 'EarlyFiles-TSR-Rubber Duck 1'),
}
VIOLIN = [373774, 373767, 373771, 373764, 373768, 373772, 373776, 373769, 373773, 373766]
KAZOO = [(706453, 62.0, 2.6), (706453, 29.7, 0.75), (857483, 6.55, 1.02), (857483, 24.66, 1.06), (857483, 3.48, 0.72), (857483, 17.4, 0.76)]
CAT = [(262314, 0, 0.95, [0.27, 0.42, 0.62, 0.95]), (333916, 0.08, 1.26, [0.62, 0.95, 1.5, 2.4])]
DUCK = [(853407, 3.45, 0.5), (853407, 4.5, 0.5), (853407, 8.12, 0.46)]

def fetch(cache, n):
  p = os.path.join(cache, f'{n}.mp3')
  if not os.path.exists(p):
    subprocess.run(['curl', '-sfL', '-o', p, f'https://cdn.freesound.org/previews/{n // 1000}/{n}_{SOURCES[n][1]}-hq.mp3'], check=True)
  return p
def pcm(*args): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', *args, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], check=True, capture_output=True).stdout, np.float32).astype(float)
def load(cache, n, at=0, secs=None): return pcm('-ss', str(at), *(['-t', str(secs)] if secs else []), '-i', fetch(cache, n))
def stretch(x, k):
  r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', f'rubberband=tempo={1 / k}:window=short:formant=preserved', '-f', 'f32le', '-'], input=x.astype(np.float32).tobytes(), check=True, capture_output=True)
  return np.frombuffer(r.stdout, np.float32).astype(float)
def quiet(x):
  """takes the hiss of the room away, without touching the voice"""
  r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'afftdn=nr=18:nf=-38:tn=1', '-f', 'f32le', '-'], input=(x / abs(x).max() * 0.9).astype(np.float32).tobytes(), check=True, capture_output=True)
  return np.frombuffer(r.stdout, np.float32).astype(float)
def level(x, w=441): return np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same'))
def pitch(x, sure=0.75):
  """median pitch in Hz of the loud part, by autocorrelation"""
  out, w, e = [], 2048, level(x)
  for a in range(0, len(x) - 2 * w, 441):
    if e[a + w] < e.max() * 0.35: continue
    h = np.hanning(2 * w); r = np.fft.irfft(abs(np.fft.rfft(x[a:a + 2 * w] * h, 8 * w)) ** 2); n = np.fft.irfft(abs(np.fft.rfft(h, 8 * w)) ** 2)
    r = r / r[0] / (n / n[0] + 1e-3); q = r[SR // 2500:SR // 110]; tops = [j for j in range(1, len(q) - 1) if q[j] >= q[j - 1] and q[j] > q[j + 1]]
    if not tops: continue
    best = max(q[j] for j in tops); k = next(j for j in tops if q[j] > 0.88 * best)
    if best < sure: continue
    out.append(SR / (SR // 2500 + k + 0.5 * (q[k - 1] - q[k + 1]) / (q[k - 1] - 2 * q[k] + q[k + 1])))
  return float(np.median(out))
def trim(x, on=0.06, off=0.02):
  e = level(x); loud = np.nonzero(e > e.max() * on)[0]; a = max(0, loud[0] - 60); b = min(len(x), np.nonzero(e > e.max() * off)[0][-1])
  x = x[a:b].copy(); x[:130] *= np.linspace(0, 1, 130); n = min(700, len(x) // 4); x[-n:] *= np.linspace(1, 0, n); return x
def rumble_off(x, hz): return np.fft.irfft(np.fft.rfft(x) * (1 / (1 + (hz / np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1)) ** 6)), len(x))  # rumble below hz
def loop(x, first, last, least, fade=0.06):
  """-> samples, start, end of the stretch that repeats"""
  w = int(fade * SR); best = (-9, 0, 0)
  e = level(x, 2205)
  for a in range(int(first[0] * SR), int(first[1] * SR), 700):
    s = x[a - w:a]; lo = max(a + int(least * SR), int(last[0] * SR)); hi = min(int(last[1] * SR), len(x) - 3000)
    if hi - lo < 4000: continue
    z = x[lo - w:hi]; n = len(z) + w; c = np.fft.irfft(np.fft.rfft(z, n) * np.conj(np.fft.rfft(s, n)), n)[:hi - lo]; p = np.cumsum(np.r_[0, z * z]); en = np.sqrt((p[w:w + hi - lo] - p[:hi - lo]) * (s * s).sum()) + 1e-9
    c = c / en - 0.25 * abs(np.log(e[lo:hi] / e[a])); k = int(np.argmax(c))
    if c[k] > best[0]: best = (c[k], a, lo + k)
  score, a, b = best; y = x[:b + 3000].copy(); k = np.linspace(0, 1, w); y[b - w:b] = x[b - w:b] * np.cos(k * np.pi / 2) ** 2 + x[a - w:a] * np.sin(k * np.pi / 2) ** 2; y[b:] = x[a:a + 3000]
  return y, a, b, score
def store(x, rate='64k'):
  x = np.r_[np.zeros(200), x / abs(x).max() * 0.9]
  m = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', '-f', 'mp3', '-'], input=x.astype(np.float32).tobytes(), check=True, capture_output=True).stdout
  return base64.b64encode(m).decode()
def main(cache):
  sets = {k: [] for k in ('violin', 'kazoo', 'cat', 'rubber_duck')}
  def put(name, x, f, ends=None, **more):
    on = int(np.nonzero(abs(x) > 0.05 * abs(x).max())[0][0]); lead = [round((n - on) / SR, 6) for n in ends] if ends else None
    steady = x[ends[0]:ends[1]] if ends else x; e = level(steady); loud = float(np.sqrt((steady[e > e.max() * 0.3] ** 2).mean()) / abs(x).max() * 0.9)
    sets[name].append({'f': round(f, 2), 'k': round(0.2 / loud, 3), **({'loop': lead} if lead else {}), **more, 'mp3': store(x)}); print(name, round(f, 1), f'{len(x) / SR:.2f}s', lead or '', more, len(sets[name][-1]['mp3']) // 1024, 'KB')
  for n in VIOLIN:
    x = rumble_off(trim(load(cache, n, 0, 4.6), 0.12), 150); x, a, b, s = loop(x, (0.7, 1.5), (2.6, 3.7), 1.3); print('  match', round(s, 3)); put('violin', x, pitch(x[4000:SR]) ** 0.5 * pitch(x[a:b]) ** 0.5, (a, b))  # its start and its middle
  for n, at, secs in KAZOO:
    x = rumble_off(trim(load(cache, n, at, secs), 0.15, 0.15), 100); t = len(x) / SR; x, a, b, s = loop(x, (0.12, t * 0.45), (t * 0.55, t - 0.07), min(0.3, t * 0.4), 0.03); print('  match', round(s, 3)); put('kazoo', x, pitch(x[a:b]), (a, b))
  for n, at, secs, sizes in CAT:
    x = rumble_off(trim(quiet(load(cache, n, at, secs)), 0.05, 0.04), 260); f = pitch(x)
    for size in sizes: y = trim(stretch(x, size * SR / len(x)), 0.05, 0.03); m = len(y) // 6; y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 1.5; put('cat', y, f, secs=round(len(y) / SR, 3))
  for n, at, secs in DUCK:  # two takes of each: the squeeze alone, for quick notes, and the squeeze and the letting go
    x = rumble_off(trim(load(cache, n, at, secs), 0.2, 0.02), 300); f = pitch(x[1300:8500], 0.4); e = level(x, 300); gap = int(0.1 * SR) + int(np.argmin(e[int(0.1 * SR):int(0.24 * SR)])); one = x[:gap].copy(); m = 900; one[-m:] *= np.linspace(1, 0, m)
    put('rubber_duck', one, f, secs=0.22); put('rubber_duck', x, f, secs=0.5)
  out = os.path.join(os.path.dirname(__file__), '../../src/audio/recordings.js')
  with open(out, 'w') as h:
    h.write('// Real recordings, made by dev/audio/recordings.py (do not edit by hand). All are Creative Commons 0 (free for any use) from freesound.org:\n')
    for n, (who, _, what) in SOURCES.items(): h.write(f'//   https://freesound.org/s/{n}/  {what}{", by " + who if who else ""}\n')
    h.write('// f: its pitch in Hz. k: evens out loudness. loop: the stretch that repeats, in seconds after the sound begins. secs: how long the word is.\n')
    h.write('export const SETS = {\n' + ''.join(f'  {k}: [\n' + ''.join('    ' + json.dumps(s, separators=(',', ':')) + ',\n' for s in v) + '  ],\n' for k, v in sets.items()) + '};\n')
  print(os.path.getsize(out) // 1024, 'KB')
main(sys.argv[1])
