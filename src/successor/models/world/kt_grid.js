import { tile, box } from './_p_track.js';
// Second round, plain: the same road with white starting boxes (pole position is yellow) and one big chequered line.
const NAVY = 0x3d3a66, WHITE = 0xffffff;
function paint({ tr, o, paint }) {
  const line = tr.len - 4, h = tr.h, n = Math.max(2, Math.round(tr.W / 2) * 2), c = tr.W / n;
  paint(box(line - 0.9, line + 0.9, -h, h), WHITE); // the finish line lies where it always did, 4 m before the way out
  for (let i = 0; i < n; i++) paint(i % 2 ? box(line, line + 0.9, -h + i * c, -h + (i + 1) * c) : box(line - 0.9, line, -h + i * c, -h + (i + 1) * c), NAVY, 0.02);
  for (let k = 0; k < o.gridSlots; k++) { const s = line - 3 - Math.floor(k / 2) * o.stagger * 2 - (k % 2) * o.stagger, l = (k % 2 ? -1 : 1) * o.width * 0.22, t = k ? WHITE : 0xffd23c; if (s < 1) continue;
    paint(box(s + 0.75, s + 1.1, l - 1.1, l + 1.1), t); for (const q of [-1.1, 0.75]) paint(box(s - 0.4, s + 0.75, l + q, l + q + 0.35), t); }
}
const T = tile({ kind: 'line', length: 30, width: 14, gridSlots: 12, stagger: 3 }, { grid: true, paint });
export default {
  id: 'kt_grid', label: 'Start Grid', family: 'Racing', size: [14, 2, 30], build: T.build, hitbox: T.hitbox,
  variants: [{ label: 'Standard', opts: {} }, { label: '12 karts, 42 m long', opts: { length: 42 } }, { label: '4 karts, short', opts: { gridSlots: 4, length: 18 } }, { label: '12 m wide, fits the other tiles', opts: { width: 12 } }],
  notes: 'The start and finish straight: white starting boxes, a yellow one for pole position, and one big chequered line. The start gate with its lights is a separate piece.',
};
