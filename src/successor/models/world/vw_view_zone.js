// Second round, plain: teal box, a pair of binoculars that look the way the camera will look.
//   view 'side' | 'top' | 'free' | 'first'; direction in degrees (side only: which way the run goes, 90 = +X).
import { TAU, lathe } from '../worldkit.js';
import { zone, icon, ZONE } from './_p_zone.js';
import { shine, YELLOW } from './_plain.js';
const BARREL = 0x4a6fd8, viewOf = (o) => (['side', 'top', 'free', 'first'].includes(o.view) ? o.view : 'side'), num = (v, d) => (v == null || v === '' || !Number.isFinite(+v) ? d : +v), HUE = { side: ZONE.view, top: 0xffa030, free: 0x5b7cff, first: ZONE.gravity };
export default zone({
  id: 'vw_view_zone', label: 'View Zone', size: [16, 10, 16], color: (o) => HUE[viewOf(o)], touch: 'touch only: the view changes while Pip is inside',
  emblem(add, e, opts, m) { // eyepieces towards the camera (+Z), big lenses towards what it sees
    const n = m.node('look', [0, 0, 0], e);
    for (const s of [-1, 1]) {
      const o = { in: n, p: [s * 0.275, 0, 0], r: [TAU / 4, 0, 0] };
      add(lathe([[0, -0.46], [0.22, -0.46, 0], [0.24, -0.54, 0], [0.3, -0.54, 0.03], [0.28, 0.06, 0], [0.17, 0.2, 0], [0.17, 0.42]], { seg: 12, fillet: 0.05, steps: 1, cos: 0.3 }), shine(BARREL), o);
      add(lathe([[0, 0.34], [0.21, 0.34], [0.23, 0.58], [0, 0.58]], { seg: 12, fillet: 0.03, steps: 1, cos: 0.3 }), shine(YELLOW), o);
    }
    add(icon([[-0.22, -0.17], [0.22, -0.17], [0.22, 0.17], [-0.22, 0.17]], 0.4), shine(YELLOW), { in: n, p: [0, 0.12, -0.12] });
  },
  move(e, t, opts, group) { const v = viewOf(opts), n = group.getObjectByName('look'), s = 0.12 * Math.sin(t * TAU / 5); n.rotation.set(v === 'top' ? -TAU / 8 : 0, v === 'free' ? t * TAU / 10 : (v === 'side' ? (num(opts.direction, 90) - 90) * TAU / 360 : 0) + s, 0, 'YXZ'); },
  variants: [{ label: 'Side view, 16 x 10 x 16 m', opts: {} }, { label: 'Top view', opts: { view: 'top' } }, { label: 'Free 3D view', opts: { view: 'free' } }, { label: 'First person', opts: { view: 'first' } }, { label: 'Side view, small, 3 x 3 x 3 m', opts: { size: [3, 3, 3] } }],
  notes: 'A clear box with a pair of binoculars that look the way the camera will look: from the side, down from the top, or all round for the free view.',
});
