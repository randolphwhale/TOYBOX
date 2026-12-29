from takes import *

KAZOO = [(706453, 62.0, 2.6), (706453, 29.7, 0.75), (857483, 6.55, 1.02), (857483, 24.66, 1.06), (857483, 3.48, 0.72), (857483, 17.4, 0.76)]
def buzz(x):
  """the paper of a kazoo, held closer to the ear: overtones made by clipping the voice, strongest where a kazoo's nose is, at 850 and 2700 Hz"""
  q = np.fft.rfftfreq(len(x), 1 / SR); hump = lambda hz, wide: np.exp(-0.5 * (np.log2(np.maximum(q, 1) / hz) / wide) ** 2)
  rough = np.fft.rfft(np.tanh(7 * x / abs(x).max() + 0.4)); rough[0] = 0; X = np.fft.rfft(x); k = np.sqrt((abs(X) ** 2).sum() / (abs(rough) ** 2).sum())
  return np.fft.irfft(X * (0.75 + 0.3 * hump(850, 0.4)) + rough * k * (0.45 * hump(850, 0.35) + 1.5 * hump(2700, 0.5)), len(x))
@recipe('kazoo', {857483: ('SlayJay_Sounds', 13315972, 'Kazoo_scales-n-arpeg'), 706453: ('Sadiquecat', 5287430, 'Plastic Kazoo Random Notes')})
def kazoo(out):
  for n, at, secs in KAZOO:
    x = buzz(rumble_off(trim(load(n, at, secs), 0.15, 0.15), 100)); t = len(x) / SR; x, a, b, s = loop(x, (0.12, t * 0.45), (t * 0.55, t - 0.07), min(0.3, t * 0.4), 0.03)
    out.put(x, pitch(x[a:b]), (a, b))
