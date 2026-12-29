from takes import *
from winds import even, held, in_tune, onset, pure, NOTE

SAM = lambda what: ('Samulis', 2475994, what)
VIOLIN = {373774: SAM('Solo violin, G3'), 373767: SAM('Solo violin, C4'), 373771: SAM('Solo violin, E4'), 373764: SAM('Solo violin, A4'), 373768: SAM('Solo violin, C5'),
  373772: SAM('Solo violin, E5'), 373776: SAM('Solo violin, G5'), 373769: SAM('Solo violin, C6'), 373773: SAM('Solo violin, E6'), 373766: SAM('Solo violin, A6')}
@recipe('violin', VIOLIN)
def violin(out):
  """One player's notes, tidied as for a record: brought into tune, evened, the scrape of the bow turned down, a little less glare"""
  for n, m in zip(VIOLIN, (55, 60, 64, 69, 72, 76, 79, 84, 88, 93)):
    f = NOTE(m); x = load(n, 0, 5); f *= 2 ** round(np.log2(pitch(x[8000:SR * 2]) / f)); x = in_tune(even(onset(rumble_off(x, f * 0.7), 0.35, 0.02), 0.13), f); x = pure(x, f, 13)
    X = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); x = np.fft.irfft(X * (0.6 + 0.4 / (1 + (q / 5200) ** 4)), len(x)); held(out, x, f, (0.6, 1.0), (1.9, 2.6), 1.2, fade=0.09)
