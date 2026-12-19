// V1-07 Water. Shape presets so tubes and lakes are useful straight from the palette (the Wave 2 water brush writes custom
// props.pts / props.poly; these presets are the sensible defaults and the fallback when no custom shape is set).
//
// tubePoints(props) -> [[x,y,z], ...] local, unscaled, bottom-centre origin (y >= 0 at the lowest point of the tube's axis
//   minus nothing: callers add the radius so the tube rests on its base). props: preset, span, rise, turns, radius, pts (custom).
//   turns winds the path (TURNS_HELP): arch humps, S-curve waves, loops in a row, spiral circles, zigzag corners.
// lakePoints(props) -> [[x,z], ...] local, unscaled, roughly inside an 8 x 8 footprint (scale the part to resize).
// All deterministic (no Math.random): the same props always give the same shape.

export const TUBE_PRESETS = ['arch', 'straight', 'scurve', 'loop', 'ring', 'spiral', 'zigzag', 'custom'];
export const LAKE_PRESETS = ['pond', 'kidney', 'lagoon', 'river', 'lshape', 'star', 'crescent', 'figure8', 'custom'];

const fin = (v, d) => (Number.isFinite(+v) && v !== '' && v !== null ? +v : d);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function tubePoints(props = {}) {
  const preset = TUBE_PRESETS.includes(props.preset) ? props.preset : 'arch';
  const span = clamp(fin(props.span, 12), 1, 400), rise = clamp(fin(props.rise, 4), -200, 200), turns = clamp(fin(props.turns, 1), 0.25, 40);
  const r = clamp(fin(props.radius, 1.6), 0.3, 20), gap = 2.3 * r; // centre-to-centre spacing that keeps neighbouring coils / loops apart
  if (preset === 'custom') {
    const raw = Array.isArray(props.pts) ? props.pts : [];
    const pts = raw.map((p) => (Array.isArray(p) ? [fin(p[0], 0), fin(p[1], 0), fin(p[2], 0)] : null)).filter(Boolean);
    if (pts.length >= 2) return pts;
  }
  const out = [];
  // F4: "Turns" winds every shape that can wind (see TURNS_HELP); it used to reach the spiral only, and even there the coils
  // merged into one blob once rise / turns dropped below the tube's thickness.
  switch (preset) {
    case 'straight': return [[0, 0, -span / 2], [0, rise, span / 2]];
    case 'scurve': { // turns = side-to-side waves
      const n = Math.max(8, Math.ceil(turns * 12));
      for (let i = 0; i <= n; i++) { const t = i / n; out.push([Math.sin(t * turns * Math.PI * 2) * span * 0.22, rise * t, (t - 0.5) * span]); }
      return out;
    }
    case 'loop': { // turns = loops in a row (a coil along X so the tube never runs into itself), lead-in / lead-out along Z
      const R = Math.max(1.5, Math.abs(rise) * 0.5 || span * 0.2, 2.2 * r), side = Math.max(2.5, gap) * turns; // R >= 2.2 r: the lead-in passes under the loop clear of it
      const n = Math.max(16, Math.ceil(turns * 16));
      const lead = Math.max(span / 2, R + gap); // lead-in / lead-out start outside the loops' reach
      out.push([-side / 2, 0, -lead]);
      for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2; out.push([t * side - side / 2, R - Math.cos(a) * R, Math.sin(a) * R]); }
      out.push([side / 2, 0, lead]);
      return out;
    }
    case 'ring': for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; out.push([Math.cos(a) * span / 2, 0, Math.sin(a) * span / 2]); } return out; // closed by the part
    case 'spiral': { // turns = full circles; each coil climbs at least the tube's thickness so the turns stay visible
      const total = (rise < 0 ? -1 : 1) * Math.max(Math.abs(rise), turns * gap);
      const n = Math.max(8, Math.ceil(turns * 16));
      for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * Math.PI * 2; out.push([Math.cos(a) * span / 2, total * t, Math.sin(a) * span / 2]); }
      return out;
    }
    case 'zigzag': { // turns = corners
      const k = Math.max(1, Math.round(turns)), n = k + 1;
      for (let i = 0; i <= n; i++) out.push([(i % 2 ? 1 : -1) * span * 0.18, rise * (i / n), (i / n - 0.5) * span]);
      return out;
    }
    default: { // arch: turns = humps (up and over, again and again)
      const n = Math.max(10, Math.ceil(turns * 10)), hgt = Math.max(0.5, rise);
      for (let i = 0; i <= n; i++) { const t = i / n; out.push([0, Math.abs(Math.sin(t * turns * Math.PI)) * hgt, (t - 0.5) * span]); }
      return out;
    }
  }
}
// which presets "Turns" affects, and what it means there (the props panel shows the row only for these)
export const TURNS_HELP = { arch: 'humps', scurve: 'side-to-side waves', loop: 'loops in a row', spiral: 'full circles', zigzag: 'corners' };
export const tubeClosed = (props = {}) => props.preset === 'ring' || (props.preset === 'custom' && props.closed === true);

export function lakePoints(props = {}) {
  const preset = LAKE_PRESETS.includes(props.preset) ? props.preset : 'pond';
  if (preset === 'custom') {
    const raw = Array.isArray(props.poly) ? props.poly : [];
    const pts = raw.map((p) => (Array.isArray(p) ? [fin(p[0], 0), fin(p[1], 0)] : null)).filter(Boolean);
    if (pts.length >= 3) return pts;
  }
  const radial = (n, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; const r = f(a); return [Math.cos(a) * r, Math.sin(a) * r]; });
  switch (preset) {
    case 'kidney': return radial(48, (a) => 3.4 + 0.55 * Math.cos(2 * a) - 0.9 * Math.max(0, Math.cos(a - 0.4)) ** 3);
    case 'lagoon': return radial(56, (a) => 3.3 + 0.45 * Math.sin(3 * a) + 0.25 * Math.cos(5 * a + 1));
    case 'river': { // a winding band along Z
      const L = [], R = [], n = 16;
      for (let i = 0; i <= n; i++) { const t = i / n, z = (t - 0.5) * 8, x = Math.sin(t * Math.PI * 2) * 1.6, w = 0.9 + 0.25 * Math.sin(t * 9); L.push([x - w, z]); R.push([x + w, z]); }
      return [...L, ...R.reverse()];
    }
    case 'lshape': return [[-4, -4], [4, -4], [4, -1], [-1, -1], [-1, 4], [-4, 4]];
    case 'star': return radial(10, (a) => { const k = Math.round((a / (Math.PI * 2)) * 10); return k % 2 ? 1.9 : 4; });
    case 'crescent': { // outer circle r 4 minus a circle r 3.2 centred at x = 2 (they cross at x 2.44, z +-3.17)
      const o = [], n = 28, a0 = Math.atan2(3.17, 2.44), b0 = Math.atan2(3.17, 0.44);
      for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (Math.PI * 2 - 2 * a0); o.push([Math.cos(a) * 4, Math.sin(a) * 4]); }
      for (let i = 1; i < n; i++) { const a = Math.PI * 2 - b0 - (i / n) * (Math.PI * 2 - 2 * b0); o.push([2 + Math.cos(a) * 3.2, Math.sin(a) * 3.2]); }
      return o;
    }
    case 'figure8': return radial(64, (a) => 2.4 + 1.6 * Math.abs(Math.cos(a)));
    default: return radial(40, (a) => 3.6 + 0.3 * Math.sin(2 * a + 0.5) + 0.15 * Math.cos(3 * a));
  }
}
