from takes import *

# seconds into the recording, and how long the cut is. Cut where the water is really hit, so that the sound is there at once.
SPLASH = [(316744, 0.19, 1.3), (212143, 0.13, 1.4), (442773, 0.075, 1.4)]
# single steps through shallow water
STEP = [(861369, 2.437, 0.3), (861369, 3.972, 0.3), (861369, 0.968, 0.26), (861369, 7.43, 0.3), (861369, 1.488, 0.26), (861369, 2.59, 0.24)]
def calm(x, rise=0.003, most=3.0):
  """single sample spikes, which click, brought down to the loudness round them; a soft first edge"""
  e = level(x, 882) * most + 1e-6; x = e * np.tanh(x / e); n = int(rise * SR); x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2; return x
def dull(x, most=1.6, w=1024):
  """takes out drops that ring and bubbles that chirp (w, 1 Jan 2027: no bubbly sounds): in every short stretch, no tone may stand out from the hiss of the water round it"""
  h = w // 4; win = np.hanning(w + 1)[:w]; z = np.r_[np.zeros(w), x, np.zeros(2 * w)]; o = np.zeros(len(z))
  for i in range(0, len(z) - w, h):
    S = np.fft.rfft(z[i:i + w] * win); a = abs(S); round_ = np.median(np.lib.stride_tricks.sliding_window_view(np.pad(a, 20, 'reflect'), 41), 1); o[i:i + w] += np.fft.irfft(S * np.minimum(1, most * round_ / (a + 1e-9))) * win / 1.5
  return o[w:w + len(x)]
def fall(x, hold, tail):
  """full for `hold` seconds, then dying away, a tenth as loud every `tail` seconds, and silent at the end"""
  t = np.arange(len(x)) / SR; n = min(int(0.08 * SR), len(x) // 3); x = x * 10 ** (-np.maximum(t - hold, 0) / tail); x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; return x
@recipe('water', {316744: ('Bird_man', 4745081, 'Big Splash'), 212143: ('qubodup', 71257, 'SPLASH'), 442773: ('qubodup', 71257, 'Big Water Splash'), 861369: ('ChristopherJngs', 8154783, 'Splashing Footsteps Shallow Water')})
def water(out):
  for kind, cuts, low, hold, tail, most, top, aim in (('splash', SPLASH, 70, 0.12, 0.6, 2.5, 3800, 0.55), ('water_step', STEP, 160, 0.05, 0.25, 1.6, 2600, 0.2)):
    for n, at, secs in cuts:
      x = fall(calm(dull(rumble_off(load(n, at, secs), low), most)), hold, tail); out.put(x, 1, kind=kind)
      # even to the ear: the same energy in what the game lets through (recorded.js turns the treble down above `top`) before it has died away
      q = np.fft.rfftfreq(len(x), 1 / SR); y = np.fft.irfft(np.fft.rfft(x) / (1 + (q / top) ** 2), len(x)) / abs(x).max() * 0.9 * np.exp(-np.maximum(np.arange(len(x)) / SR - 0.07, 0) / (0.28 if kind == 'splash' else 0.07))
      out[-1]['k'] = round(float(aim / np.sqrt((y ** 2).sum() / SR) / 5), 3)
