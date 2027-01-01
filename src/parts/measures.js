// Pieces whose size is set in metres (a net's width and height, a ladder's length) instead of by a scale.
//
// A definition names the settings that are its size, and everything else follows from that: they stand under Placement instead of
// Settings, the size arrows (key 3) drag them, and the outline in the editor grows with them.
//
//   measures: { x: 'width', y: 'height' }                      a side with no entry gets no arrow (a net has no depth)
//   measures: { x: { prop: 'radius', per: 2 }, z: { prop: 'radius', per: 2 } }   per = metres the outline grows for each 1 of the setting
//   measures: { y: 'anchor', also: ['length'] }                also = belongs under Placement, but no arrow can show it
//   measures: { x: { prop: 'cols', whole: true } }             whole = whole numbers only. from = the least an arrow goes to. signed = it may be
//                                                              negative (a route that goes down), and an arrow keeps the direction
//   measures: { z: false }                                     the piece has no such side now, though it scales: no arrow and no slider (a straight fence)
//   measures: (part) => ({ ... })                              when it depends on another setting, such as a route's shape
//
// The outline is def.size at the default settings and changes by `per` from there. Where that is not enough, the definition has its own
// sizeFor(part) (and baseFor(part) if the middle of its base is not where the piece is placed), and the arrows still work: they look for
// the value whose outline reaches the arrow.
//
// Next to scaleMode: an arrow of a side named here changes that setting, the corners and the other arrows scale the piece as before.
const AXES = ['x', 'y', 'z'];
const NONE = { x: null, y: null, z: null, also: [], keys: [], off: [] };

export function measuresOf(def, part = null) {
  let m = def?.measures; if (!m || def.isTemplate) return NONE;
  if (typeof m === 'function') m = m(part || { props: {} }) || {};
  const out = { also: [...(m.also || [])], off: AXES.filter((a) => m[a] === false) };
  for (const a of AXES) { const v = m[a], e = typeof v === 'string' ? { prop: v } : v; out[a] = e && def.props?.[e.prop] ? { per: 1, ...e } : null; }
  out.keys = [...new Set([...['x', 'y', 'z'].map((a) => out[a]?.prop), ...out.also])].filter((k) => k && def.props?.[k]);
  return out;
}
const limits = (s) => { const r = s.hard || [s.min, s.max]; return [Number.isFinite(+r[0]) ? +r[0] : 0, Number.isFinite(+r[1]) ? +r[1] : 1000]; };
const valueOf = (def, part, k) => { const s = def.props[k], v = +(part?.props?.[k] ?? s.default), [a, b] = limits(s); return Math.min(b, Math.max(a, Number.isFinite(v) ? v : +s.default || a)); };

function plainSize(def, part) {
  const size = [...def.size], M = measuresOf(def, part);
  AXES.forEach((a, i) => { const e = M[a]; if (e) size[i] = Math.max(0.05, size[i] + e.per * (valueOf(def, part, e.prop) - def.props[e.prop].default)); });
  return size;
}
// called once for every definition as it is registered: the outline follows the settings
export function fitMeasures(def) {
  if (def?.measures && !def.sizeFor && Array.isArray(def.size)) def.sizeFor = (part) => plainSize(def, part);
}
const sizeAt = (def, part) => { const s = def.sizeFor?.(part); return Array.isArray(s) ? s : def.size; };

// The settings that bring the outline (before part.scale) to `want` = { x, y, z } metres. Sides that are left out stay.
// -> the changed props, or null when nothing can change
export function measuredProps(def, part, want) {
  const M = measuresOf(def, part), props = {}; let any = false;
  AXES.forEach((a, i) => {
    const e = M[a]; if (!e || !(want[a] > 0) || props[e.prop] !== undefined) return;
    const [a0, a1] = limits(def.props[e.prop]), down = e.signed && valueOf(def, part, e.prop) < 0, sign = down ? -1 : 1, lo = e.signed ? 0 : Math.max(a0, e.from ?? a0), hi = down ? -a0 : a1;
    const at = (v) => sizeAt(def, { ...part, props: { ...part.props, ...props, [e.prop]: v * sign } })[i];
    if (at(hi) - at(lo) < 0.01) return; // this setting does not change this side
    let p = lo, q = hi; for (let n = 0; n < 40 && q - p > 1e-4; n++) { const m = (p + q) / 2; if (at(m) < want[a]) p = m; else q = m; }
    // whole things (columns, wall levels) stay whole; metres stop at a centimetre, or at the slider's own step where that fits as well
    const to = (unit) => Math.min(hi, Math.max(lo, Math.round((p + q) / 2 / unit) * unit)), off = (v) => Math.abs(at(v) - want[a]);
    let v = to(e.whole ? 1 : 0.01); const step = +def.props[e.prop].step, now = Math.abs(valueOf(def, part, e.prop));
    for (const w of [step > 0 ? to(step) : v, now]) if (w >= lo && w <= hi && off(w) <= off(v) + 0.006) v = w;
    props[e.prop] = +(v * sign).toFixed(3) || 0; any = true;
  });
  return any ? props : null;
}
