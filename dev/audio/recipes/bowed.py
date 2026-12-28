from takes import *

SAM = lambda what: ('Samulis', 2475994, what)
VIOLIN = {373774: SAM('Solo violin, G3'), 373767: SAM('Solo violin, C4'), 373771: SAM('Solo violin, E4'), 373764: SAM('Solo violin, A4'), 373768: SAM('Solo violin, C5'),
  373772: SAM('Solo violin, E5'), 373776: SAM('Solo violin, G5'), 373769: SAM('Solo violin, C6'), 373773: SAM('Solo violin, E6'), 373766: SAM('Solo violin, A6')}
@recipe('violin', VIOLIN)
def violin(out):
  for n in VIOLIN:
    x = rumble_off(trim(load(n, 0, 4.6), 0.12), 150); x, a, b, s = loop(x, (0.7, 1.5), (2.6, 3.7), 1.3)
    out.put(x, pitch(x[4000:SR]) ** 0.5 * pitch(x[a:b]) ** 0.5, (a, b))  # its start and its middle
