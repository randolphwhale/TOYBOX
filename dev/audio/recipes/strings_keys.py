from takes import *
from winds import even
# Strings, keyboards, bars and bells. Three have no free recording that is fit for use and are worked out below instead: lute, epiano, and the
# motor of the vibraphone (its bars are real). The oud's plucks are real; whoever recorded them looped their tails, so those are darkened here.
VSCO = lambda what: ('sgossner', 2475994, what)

def tune(x, lo, hi, a=0.05, b=0.7):
  """pitch in Hz between lo and hi, by autocorrelation of one long window, then finer: the middle of what its first eight overtones say, each by its strength"""
  s = x[int(a * SR):int(b * SR)]; n = 1 << int(np.ceil(np.log2(len(s) * 2))); h = np.hanning(len(s))
  r = np.fft.irfft(abs(np.fft.rfft(s * h, n)) ** 2); w = np.fft.irfft(abs(np.fft.rfft(h, n)) ** 2); r = r / r[0] / (w / w[0] + 1e-3)
  p, q = int(SR / hi), int(SR / lo) + 2; k = p + int(np.argmax(r[p:q])); g = SR / (k + 0.5 * (r[k - 1] - r[k + 1]) / (r[k - 1] - 2 * r[k] + r[k + 1])); m = 1 << 20; S = abs(np.fft.rfft(s * h, m)); F = np.fft.rfftfreq(m, 1 / SR); say = []
  for i in range(1, 9):
    if i * g < SR / 2.2: u = np.searchsorted(F, i * g * 0.985); v = np.searchsorted(F, i * g * 1.015); j = u + int(np.argmax(S[u:v])); say.append((F[j] / i, S[j] ** 0.6))
  say.sort(); c = np.cumsum([b for _, b in say]); return float(say[int(np.searchsorted(c, c[-1] / 2))][0])
def bar_tune(x, lo, hi, a=0.05, b=1.2):
  """pitch of the lowest tone of a bar or bell, whose other tones are not in tune with it"""
  s = x[int(a * SR):int(b * SR)]; m = 1 << 20; S = abs(np.fft.rfft(s * np.hanning(len(s)), m)); f = np.fft.rfftfreq(m, 1 / SR); return float(f[np.argmax(S * (f > lo) * (f < hi))])
def start(x, on=0.05, lead=0.002):
  """begins at the stroke"""
  e = level(x, 88); a = max(0, int(np.nonzero(e > e.max() * on)[0][0] - lead * SR)); x = x[a:].copy(); n = int(lead * SR); x[:n] *= np.linspace(0, 1, n); return x
def out_of(x):
  """the same for a stroke in the middle of a performance: begins at the sharpest rise in the first quarter second, not in the last note's ring"""
  e = level(x, 88); g = np.log(e[220:int(0.25 * SR)] / e.max() + 0.03); a = max(0, 220 + int(np.argmax(g[220:] - g[:-220])) - 60); x = x[a:].copy(); n = 132; x[:n] *= np.linspace(0, 1, n) ** 2; return x
def tail(x, secs, fade=0.45):
  """at most secs long, dying away over the last part"""
  x = x[:int(secs * SR)].copy(); n = int(len(x) * fade); x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; return x
def dark(x, hz, db):
  """lowers what lies above hz, by up to db"""
  f = np.fft.rfftfreq(len(x), 1 / SR); g = 10 ** (-db / 20); return np.fft.irfft(np.fft.rfft(x) * (g + (1 - g) / (1 + (f / hz) ** 4)), len(x))
def fading(x, hz, db, a=0.1):
  """loses its brightness as it rings, as a real string does: db per second at hz, more above it. Untouched for the first a seconds"""
  n, h = 2048, 512; w = np.hanning(n + 1)[:n]; y = np.zeros(len(x) + 2 * n); z = np.r_[np.zeros(n), x, np.zeros(2 * n)]; f = np.fft.rfftfreq(n, 1 / SR)
  for i in range(0, len(x) + n, h): y[i:i + n] += np.fft.irfft(np.fft.rfft(z[i:i + n] * w) * 10 ** (-db / 20 * np.maximum(0, (i - n / 2) / SR - a) * (f / hz) ** 1.2)) * w / 1.5
  return y[n:n + len(x)]
def struck(out, notes, secs, rate='128k', bar=False, shape=None, hum=40, lo=0.75, hi=1.33):
  """notes: (sound, at, about how high in Hz, and the seconds until its player strikes another)"""
  for n, at, near, *free in notes:
    x = rumble_off(load(n, max(0, at - 0.1) if at else 0, secs + 1.5), hum); x = out_of(x) if at else start(x); f = (bar_tune if bar else tune)(x, near * lo, near * hi)
    if shape: x = shape(x, f)
    out.put(tail(x, min(free + [secs])), f, rate=rate)

SECTION = {372815: 'Cello section, B2', 372824: 'Cello section, F3', 374579: 'Violin section, B3', 374585: 'Violin section, F#4', 374581: 'Violin section, C5', 374587: 'Violin section, G5', 374583: 'Violin section, D6'}
@recipe('strings', {n: VSCO(w) for n, w in SECTION.items()})
def strings(out):
  for (n, w), near in zip(SECTION.items(), (123.5, 174.6, 246.9, 370, 523, 784, 1175)):
    x = rumble_off(load(n), near * 0.6); e = level(x, 8820); a = int(np.nonzero(e > e.max() * 0.62)[0][0]); x = x[a:a + 5 * SR].copy(); e = level(x, 13230); x = even(x, 0.3); x /= abs(x).max()  # into the swell of the bows, then even
    w = int(0.3 * SR); best = (-9,)
    for s in range(int(0.34 * SR), int(0.75 * SR), 300):
      p = x[s - w:s]; z = x[s + int(1.05 * SR) - w:s + int(1.3 * SR)]; m = len(z) + w; c = np.fft.irfft(np.fft.rfft(z, m) * np.conj(np.fft.rfft(p, m)), m)[:len(z) - w]; q = np.cumsum(np.r_[0, z * z]); c /= np.sqrt((q[w:w + len(c)] - q[:len(c)]) * (p * p).sum()); k = int(np.argmax(c))
      if c[k] > best[0]: best = (c[k], s, s + int(1.05 * SR) + k)
    r, a, b = best; k = np.linspace(0, np.pi / 2, w); u, v = np.cos(k), np.sin(k); y = x[:b + 3000].copy(); y[b - w:b] = (x[b - w:b] * u + x[a - w:a] * v) / np.sqrt(1 + 2 * max(0, r) * u * v); y[b:] = x[a:a + 3000]  # many players: the ends differ, so blend by power
    n = int(0.03 * SR); y[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2; print('  match', round(r, 2)); out.put(y, tune(y, near * 0.9, near * 1.1, 0.05, b / SR), (a, b), rate='128k')

PIZZ = {372724: ('Cello section, plucked, B2', 123.5), 372732: ('Cello section, plucked, F3', 174.6), 372727: ('Cello section, plucked, C4', 261.6), 374497: ('Violin section, plucked, F#4', 370), 374504: ('Violin section, plucked, C5', 523), 374499: ('Violin section, plucked, G5', 784), 374495: ('Violin section, plucked, D6', 1175)}
@recipe('pizz', {n: VSCO(w) for n, (w, _) in PIZZ.items()})
def pizz(out): struck(out, [(n, 0, f) for n, (_, f) in PIZZ.items()], 1.2, '128k', hum=70)

HARP = {373569: ('F2', 87.3), 373562: ('C3', 130.8), 373572: ('G3', 196), 373565: ('D4', 293.7), 373556: ('A4', 440), 373568: ('E5', 659), 373560: ('B5', 988)}
@recipe('harp', {n: VSCO('Concert harp, ' + w) for n, (w, _) in HARP.items()})
def harp(out): struck(out, [(n, 0, f) for n, (_, f) in HARP.items()], 1.95)

HARPSI = {381479: ('C2, sounds C3', 130.8), 381481: ('D#3, sounds D#4', 311), 381460: ('A2, sounds A3', 220), 381465: ('A3, sounds A4', 440), 381482: ('C5, sounds C6', 1046.5), 381471: ('D#5, sounds D#6', 1244.5), 381477: ('C4, sounds C5', 523), 381464: ('A4, sounds A5', 880)}
@recipe('harpsi', {n: ('pjcohen', 394391, 'Harpsichord, ' + w) for n, (w, _) in HARPSI.items() if n not in (381482,)})
def harpsi(out): struck(out, sorted([(n, 0, f) for n, (_, f) in HARPSI.items() if n != 381482], key=lambda a: a[2]), 1.6, '128k', hum=70)

KOTO = [(365215, 564.60, 117.8, 1.8), (365215, 378.52, 158.5, 0.98), (365242, 716.87, 227.9, 2.1), (365215, 411.49, 323), (365215, 374.87, 407), (365215, 30.01, 606), (365215, 584.81, 903)]
@recipe('koto', {365215: ('RutgerMuller', 179538, 'A koto in Japan, played by a beginner, 2'), 365242: ('RutgerMuller', 179538, 'A koto in Japan, played by a beginner, 3')})
def koto(out): struck(out, KOTO, 2.1, hum=60)

BANJO = [(411781, 58.38, 90.7, 0.7), (411781, 1.60, 181, 1.3), (411781, 32.06, 215, 1.45), (411781, 50.21, 274, 0.98), (411781, 8.66, 323, 0.8), (411781, 38.55, 364)]
@recipe('twang', {411781: ('starvingpony', 3553350, 'Banjo Improv')})
def twang(out):
  """Recorded on a telephone: the room's hiss is taken away and what lies between the overtones turned down once the string rings"""
  def tidy(x, f): x = quiet(quiet(x)); return fading(cleaner(x, np.full(len(x), f), f, 22, width=40, lead=0.05), 4000, 14, 0.08)
  struck(out, BANJO, 1.4, hum=70, shape=tidy)

UPRIGHT = {373034: ('E1', 41.2), 373032: ('A#1', 58.3), 373023: ('D2', 73.4), 373028: ('F#2', 92.5), 373021: ('C#3', 138.6), 373026: ('E3', 164.8)}
@recipe('upright', {n: VSCO('Double bass, plucked, ' + w) for n, (w, _) in UPRIGHT.items()})
def upright(out): struck(out, [(n, 0, f) for n, (_, f) in UPRIGHT.items()], 1.9, hum=30)

MARIMBA = {373579: ('C3', 130.8), 373585: ('G3', 196), 373583: ('F4', 349), 373580: ('C5', 523), 373586: ('G5', 784), 373578: ('B5', 988), 373584: ('F6', 1397)}
@recipe('marimba', {n: VSCO('Marimba, ' + w) for n, (w, _) in MARIMBA.items()})
def marimba(out): struck(out, [(n, 0, f) for n, (_, f) in MARIMBA.items()], 1.6, '128k', True)

VIBES = [(593541, 0, 261.6), (33187, 0, 349), (593540, 0, 523)]
@recipe('vibes', {593541: ('jonwalter43', 11059300, 'Vibraphone, low C, soft mallet'), 33187: ('Komponist', 85641, 'Vibraphone, F4, hard stick'), 593540: ('jonwalter43', 11059300, 'Vibraphone, high C, soft mallet')})
def vibes(out):
  """The bars are real; the motor's tremolo is added: discs that turn in the tubes under the bars and let the lowest tone through, and shut it off, five times a second"""
  def motor(x, f):
    if 330 < f < 370: x = dark(x, 900, 14)  # the hard stick made as soft as the others
    t = np.arange(len(x)) / SR; S = np.fft.rfft(x); F = np.fft.rfftfreq(len(x), 1 / SR); low = np.fft.irfft(S / (1 + (F / (f * 2)) ** 8), len(x)); d = 0.5 - 0.5 * np.cos(2 * np.pi * 5 * t); return low * (1 - 0.6 * d) + (x - low) * (1 - 0.2 * d)
  struck(out, VIBES, 2.7, bar=True, shape=motor)

BELL = [(369999, 7.40, 1175), (370004, 8.64, 1330), (370005, 0, 1668), (369997, 0, 1765)]  # those whose lowest tone rings steadily
@recipe('bell', {n: ('radwoc', 876304, 'Chromatic handbells, ' + w) for n, w in ((369999, 'D'), (370004, 'E'), (370005, 'G#'), (369997, 'A'))})
def bell(out): struck(out, BELL, 2.6, '128k', True, lambda x, f: dark(x, f * 1.9, 13), hum=300, lo=0.9, hi=1.1)

CELESTA = {420489: ('A', 440), 420494: ('C', 523), 420493: ('D#', 622), 420496: ('F#', 740), 420498: ('G#', 831)}
@recipe('celesta', {n: ('Macsat-Rd', 7287741, 'Celesta, middle ' + w) for n, (w, _) in CELESTA.items()})
def celesta(out): struck(out, [(n, 0, f) for n, (_, f) in CELESTA.items()], 2.2, '128k', True, hum=150)

OUD = [(160461, 5.89, 103.9), (160461, 15.17, 130.8), (160461, 28.22, 174.5), (160461, 40.16, 220), (160461, 54.02, 261.6), (160461, 70.86, 349)]
@recipe('oud', {160461: ('a deleted user', 1, 'Oud, twenty notes')})
def oud(out):
  def course(x, f):  # looped, the tail had lost the slow beating of the oud's paired strings: a second string, 4 cents off, comes in with the tail
    n = len(x); two = np.interp(np.arange(n) * 2 ** (4 / 1200), np.arange(n), x, right=0); return fading(x + two * 0.6 * np.clip((np.arange(n) / SR - 0.06) / 0.2, 0, 1), 2500, 22, 0.06)
  struck(out, OUD, 1.7, '128k', shape=course, hum=60)

def lute_string(f, secs, r):
  """A lute, worked out: a pair of gut strings a hair apart, plucked softly with the finger; each overtone starts as strong as the place and width of the pluck allow and dies the sooner the higher it is; and a light round body that knocks and colours"""
  t = np.arange(int(secs * SR)) / SR; x = np.zeros(len(t))
  low = np.clip((260 - f) / 120, 0, 1)
  for cents, loud, late in ((-1.3, 1, 0), (1.6, 0.8 * (1 - low * 0.6), 0.004), (1201.5, 0.55 * low, 0.004)):  # its low strings are paired with one an octave above
    g = f * 2 ** (cents / 1200); y = np.zeros(len(t)); s = t - late
    for n in range(1, int(min(60, 9000 / f)) + 1):
      h = n * g * np.sqrt(1 + 6e-5 * n * n); a = np.sin(np.pi * n * 0.11) / n / (1 + (h / 3600) ** 2); k = 1.6 + 0.0035 * h + 9e-8 * h * h * (1 if h < 6000 else 2)
      y += a * (0.75 * np.exp(-k * 1.9 * s) + 0.25 * np.exp(-k * 0.7 * s)) * np.sin(2 * np.pi * h * s) * (s > 0)
    x += loud * y
  knock = r.standard_normal(len(t)) * np.exp(-t / 0.006); S = np.fft.rfft(x + knock * 0.10 * abs(x).max(), 2 * len(t)); F = np.fft.rfftfreq(2 * len(t), 1 / SR); body = np.full(len(F), 0.45 + 0j)
  for hz, q, a in ((135, 7, 0.9), (262, 9, 1.1), (410, 11, 0.9), (590, 12, 0.8), (880, 9, 1.0), (1350, 6, 1.1), (2300, 4, 0.7)): body += a * (1j * F * hz / q) / (hz * hz - F * F + 1j * F * hz / q)
  return np.fft.irfft(S * body)[:len(t)]
@recipe('lute', {})
def lute(out):
  r = np.random.default_rng(4)
  for m in (43, 49, 55, 61, 67, 73, 79): f = 440 * 2 ** ((m - 69) / 12); x = tail(lute_string(f, 1.8, r), 1.8); x[:22] *= np.linspace(0, 1, 22); out.put(x, f, rate='128k')

@recipe('epiano', {})
def epiano(out):
  """An electric piano with tines (Rhodes), worked out: a hammer strikes a steel tine that swings before a magnet. The nearer it swings the more the magnet bends the wave, hence the bark that mellows as the note dies; the tine's own second tone gives the short chime at the start"""
  for m in (36, 47, 57, 67, 77, 88):
    f = 440 * 2 ** ((m - 69) / 12); t = np.arange(int(2.7 * SR)) / SR; u = max(0, (m - 36) / 52)
    swing = 0.95 * (1 - 0.6 * u) * (0.35 * np.exp(-t * 3.2) + 0.65 * np.exp(-t * (0.55 + 0.9 * u))) * (1 - np.exp(-t / 0.0012))
    z = swing * np.sin(2 * np.pi * f * t) + 0.010 * np.exp(-t * 9) * np.sin(2 * np.pi * f * 2.0 * t); flux = 1 / (1 + (z - 0.52) ** 2 * 1.6); v = np.gradient(flux) * SR / (2 * np.pi * f)
    v += 0.10 * (1 - 0.35 * u) * np.exp(-t * (11 + 16 * u)) * np.sin(2 * np.pi * min(f * 7.1, 9000) * t); hit = np.random.default_rng(m).standard_normal(len(t)) * np.exp(-t / 0.004); hit = dark(hit, 700, 40); v += 0.05 * hit / abs(hit).max()
    v = tail(v - v.mean(), 2.7, 0.4); v[:40] *= np.linspace(0, 1, 40); out.put(v, f, rate='128k')

KALIMBA = {441142: ('G3', 196), 441140: ('D4', 296), 441141: ('G4', 393), 441133: ('B4', 500), 441137: ('E5', 665), 441143: ('G5', 793)}
@recipe('kalimba', {n: ('nemaavla', 2007100, 'Kalimba ' + w) for n, (w, _) in KALIMBA.items()})
def kalimba(out): struck(out, [(n, 0, f) for n, (_, f) in KALIMBA.items()], 1.9, '128k', True, hum=110)
