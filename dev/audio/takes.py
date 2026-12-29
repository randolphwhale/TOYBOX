#!/usr/bin/env python3
"""Makes src/audio/rec/<id>.js: the real recordings behind the Music Room's real instruments. One recipe each, in recipes/*.py.
   TAKES=CACHE_DIR python3 dev/audio/takes.py [id ...]      (needs numpy, ffmpeg with librubberband, and for the cat, choir and duck pyworld and praat-parselmouth; fetches what is not in the cache)
Every source is Creative Commons 0 on freesound.org, https://freesound.org/s/<number>/ . Only CC0 may be added.
Each take is trimmed, tuned (its pitch is measured and written beside it), levelled and stored as a small MP3 inside a module, so the
offline page works too. A held take gets a stretch that repeats: the two ends are chosen where the wave matches itself, and blended."""
import base64, json, os, subprocess, sys
import numpy as np
SR = 44100
RECIPES = {}  # id -> (sources, make)
CACHE = os.environ.get('TAKES', '/tmp/takes')
def recipe(id, sources):
  """sources: freesound number -> (uploader's name, uploader's number, what it is). Only Creative Commons 0 may be used: check the page."""
  def keep(make): RECIPES[id] = (sources, make); return make
  return keep

def fetch(n):
  p = os.path.join(CACHE, f'{n}.mp3'); os.makedirs(CACHE, exist_ok=True)
  if not os.path.exists(p):
    who = next(s[n][1] for s, _ in RECIPES.values() if n in s)
    subprocess.run(['curl', '-sfL', '--retry', '3', '-o', p, f'https://cdn.freesound.org/previews/{n // 1000}/{n}_{who}-hq.mp3'], check=True)
  return p
def pcm(*args): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', *args, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], check=True, capture_output=True).stdout, np.float32).astype(float)
def load(n, at=0, secs=None): return pcm('-ss', str(at), *(['-t', str(secs)] if secs else []), '-i', fetch(n))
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
def store(x, rate='128k'):  # below 96k the treble is mostly damage, which sounds metallic
  x = np.r_[np.zeros(200), x / abs(x).max() * 0.9]
  m = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', '-f', 'mp3', '-'], input=x.astype(np.float32).tobytes(), check=True, capture_output=True).stdout
  return base64.b64encode(m).decode()
def cleaner(x, hz, f, db, width=28, lead=0.0):
  """turns down by db what lies between the overtones: breath, bow scrape, hiss. x: samples whose pitch at every sample is hz; f: about how high.
  The pitch is ironed flat first, so that the gaps between overtones are narrow, and its movement is put back after. lead: seconds at the start left alone"""
  n = len(x); X = np.fft.rfft(x); up = np.fft.irfft(np.r_[X, np.zeros(2 * n + 1 - len(X))], 4 * n) * 4; at = np.r_[0, np.cumsum(hz / f)[:-1]]  # where each old sample goes
  new = np.interp(np.arange(int(at[-1])), at, np.arange(n)); y = np.interp(new * 4, np.arange(4 * n), up)
  w, h = 4096, 1024; win = np.hanning(w + 1)[:w]; z = np.r_[np.zeros(w), y, np.zeros(2 * w)]; o = np.zeros(len(z)); q = np.fft.rfftfreq(w, 1 / SR); near = np.abs(q - np.round(q / f) * f); near[q < f / 2] = f
  keep = np.clip(1.5 - (near - 0.5 * q * (2 ** (width / 1200) - 1)) / 22, 0, 1); g = 10 ** (-db / 20); mask = g + (1 - g) * keep
  for i in range(0, len(z) - w, h): o[i:i + w] += np.fft.irfft(np.fft.rfft(z[i:i + w] * win) * mask) * win / 1.5
  o = o[w:w + len(y)]; m = len(o); O = np.fft.rfft(o); up = np.fft.irfft(np.r_[O, np.zeros(2 * m + 1 - len(O))], 4 * m) * 4; r = np.interp(np.minimum(at, m - 1) * 4, np.arange(4 * m), up)
  if lead: k = np.clip((np.arange(n) / SR - lead) / 0.05, 0, 1); r = x * (1 - k) + r * k
  return r
class Set(list):
  """the takes of one instrument"""
  def put(self, x, f, ends=None, rate='128k', **more):
    """x: samples. f: pitch in Hz. ends: (start, end) in samples of the stretch that repeats, for a held sound. secs=: how long a word is"""
    on = int(np.nonzero(abs(x) > 0.05 * abs(x).max())[0][0]); lead = [round((n - on) / SR, 6) for n in ends] if ends else None
    steady = x[ends[0]:ends[1]] if ends else x; e = level(steady); loud = float(np.sqrt((steady[e > e.max() * 0.3] ** 2).mean()) / abs(x).max() * 0.9)
    self.append({'f': round(f, 2), 'k': round(0.2 / loud, 3), **({'loop': lead} if lead else {}), **more, 'mp3': store(x, rate)}); print('  ', round(f, 1), f'{len(x) / SR:.2f}s', lead or '', more, len(self[-1]['mp3']) // 1024, 'KB')
def make(id):
  sources, how = RECIPES[id]; print(id); out = Set(); how(out)
  p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/audio/rec', id + '.js')
  with open(p, 'w') as h:
    h.write(f'// Real recordings, made by dev/audio/takes.py {id} (do not edit by hand). All are Creative Commons 0 (free for any use), from freesound.org:\n' if sources else f'// Computed, not recorded: made by dev/audio/takes.py {id} (do not edit by hand).\n')
    for n, (who, _, what) in sources.items(): h.write(f'//   https://freesound.org/s/{n}/  {what}, by {who}\n')
    h.write('// f: its pitch in Hz. k: evens out loudness. loop: the stretch that repeats, in seconds after the sound begins. secs: how long the word is.\n')
    h.write('export default [\n' + ''.join('  ' + json.dumps(s, separators=(',', ':')) + ',\n' for s in out) + '];\n')
  print('  ', os.path.getsize(p) // 1024, 'KB')
if __name__ == '__main__':
  sys.modules['takes'] = sys.modules['__main__']; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, 'recipes'))
  for f in sorted(os.listdir(os.path.join(here, 'recipes'))):
    if f.endswith('.py'): __import__(f[:-3])
  for id in sys.argv[1:] or RECIPES: make(id)
