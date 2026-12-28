from takes import *

KAZOO = [(706453, 62.0, 2.6), (706453, 29.7, 0.75), (857483, 6.55, 1.02), (857483, 24.66, 1.06), (857483, 3.48, 0.72), (857483, 17.4, 0.76)]
@recipe('kazoo', {857483: ('SlayJay_Sounds', 13315972, 'Kazoo_scales-n-arpeg'), 706453: ('Sadiquecat', 5287430, 'Plastic Kazoo Random Notes')})
def kazoo(out):
  for n, at, secs in KAZOO:
    x = rumble_off(trim(load(n, at, secs), 0.15, 0.15), 100); t = len(x) / SR; x, a, b, s = loop(x, (0.12, t * 0.45), (t * 0.55, t - 0.07), min(0.3, t * 0.4), 0.03)
    out.put(x, pitch(x[a:b]), (a, b))
