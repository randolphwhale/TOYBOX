// The 2.5D path ("2D Path", vw_path): an upright band that runs along a line drawn on the ground and reaches up and down without
// end. Pure maths, shared by play (kits/view/bandPlay.js), the editor (ui/view/editBand.js) and Path Land (gfx/bandLand.js).
//
//   bandOf(part) -> Band            world-space band of a vw_path part (cached by its shape)
//   makeBand({ pts: [[x, z], ...], closed, curve: 'smooth'|'round', radius }) -> Band
//   Band = { length, closed, spec,
//     pos(s, side = 0, out?) -> {x, z}   s metres along, `side` metres toward the camera; an open band runs on straight past its ends
//     heading(s) -> rad                  which way "right" runs at s: (sin a, cos a). Continuous along the band, never wrapped
//     mean(s, w) -> rad                  heading averaged over s - w .. s + w (what the camera looks along: corners ease in and out)
//     curl(s, w = 4) -> 1/m              + when the band bends toward the camera (the camera stands inside the bend)
//     nearest(x, z, near?, reach = 3) -> { s, side, dist }   the whole band, or only the stretch around `near`: at a crossing
//                                        Lad keeps to the strand he is on
//     strands(x, z, within) -> [nearest...]   every stretch passing that close: laps of a spiral, both arms of a crossing
//     wrap(s), delta(a, b) -> signed metres from a to b, the short way round a closed band }
//
// Everything reads the line as drawn: he runs to the right along it, and the camera stands on its right-hand side, looking left across it.
import { makePath, transformPts } from './Path.js';

const STEP = 0.2, TAU = Math.PI * 2;
export const BAND_TYPE = 'vw_path';
export const DEFAULT_BAND = [[0, 0], [14, 0], [24, -9], [38, -9]];

export function makeBand(spec = {}) {
  let pts = (Array.isArray(spec.pts) ? spec.pts : []).map((p) => [+p[0] || 0, +p[p.length - 1] || 0]);
  if (pts.length < 2) pts = DEFAULT_BAND.map((p) => [...p]);
  const curve = spec.curve === 'round' ? 'round' : 'smooth', radius = Number.isFinite(+spec.radius) ? Math.max(1, +spec.radius) : 6;
  const path = makePath({ pts: pts.map((p) => [p[0], 0, p[1]]), closed: !!spec.closed, curve, radius });
  const closed = path.closed, L = Math.max(0.01, path.length), n = Math.max(2, Math.ceil(L / STEP)), h = L / n;
  const X = new Float64Array(n + 1), Z = new Float64Array(n + 1), H = new Float64Array(n + 1), I = new Float64Array(n + 1);
  const at = { x: 0, y: 0, z: 0 };
  for (let i = 0; i <= n; i++) { path.at(closed && i === n ? 0 : i * h, at); X[i] = at.x; Z[i] = at.z; }
  // headings from the chords either side, unwound so they never jump by a turn
  for (let i = 0; i <= n; i++) {
    const a = i ? i - 1 : closed ? n - 1 : 0, b = i < n ? i + 1 : closed ? 1 : n; let v = Math.atan2(X[b] - X[a], Z[b] - Z[a]);
    if (i) v += TAU * Math.round((H[i - 1] - v) / TAU);
    H[i] = v;
  }
  for (let i = 1; i <= n; i++) I[i] = I[i - 1] + ((H[i - 1] + H[i]) / 2) * h; // running sum of the heading
  const turn = closed ? H[n] - H[0] : 0;
  const wrap = (s) => (closed ? ((s % L) + L) % L : s < 0 ? 0 : s > L ? L : s);
  const heading = (s) => {
    let k = 0; if (closed) { k = Math.floor(s / L); s -= k * L; }
    const f = Math.min(n, Math.max(0, s / h)), i = Math.min(n - 1, f | 0);
    return H[i] + (H[i + 1] - H[i]) * (f - i) + k * turn;
  };
  const sum = (s) => { // of the heading, from 0 to s
    let k = 0; if (closed) { k = Math.floor(s / L); s -= k * L; }
    if (s < 0) return H[0] * s; if (s > L) return I[n] + H[n] * (s - L);
    const f = s / h, i = Math.min(n - 1, f | 0), t = f - i, base = I[i] + (H[i] + (H[i + 1] - H[i]) * t / 2) * t * h;
    return k ? base + k * I[n] + turn * (k * s + (L * k * (k - 1)) / 2) : base;
  };
  const mean = (s, w) => (w > 0.01 ? (sum(s + w) - sum(s - w)) / (2 * w) : heading(s));
  const band = {
    length: L, closed, wrap, heading, mean, spec: { pts, closed, curve, radius },
    curl: (s, w = 4) => -(heading(s + w) - heading(s - w)) / (2 * w),
    pos(s, side = 0, out = {}) {
      let over = 0; if (closed) s = wrap(s); else if (s < 0) { over = s; s = 0; } else if (s > L) { over = s - L; s = L; }
      const f = s / h, i = Math.min(n - 1, f | 0), t = f - i, a = heading(s), ax = Math.sin(a), az = Math.cos(a);
      out.x = X[i] + (X[i + 1] - X[i]) * t + ax * over - az * side; out.z = Z[i] + (Z[i + 1] - Z[i]) * t + az * over + ax * side; return out;
    },
    delta(a, b) { let d = b - a; if (closed) d -= L * Math.round(d / L); return d; },
    nearest(x, z, near = null, reach = 3) {
      let i0 = 0, i1 = n - 1;
      if (near != null) { const c = Math.floor(near / h), r = Math.ceil(reach / h); i0 = c - r; i1 = c + r; if (!closed) { i0 = Math.max(0, i0); i1 = Math.min(n - 1, i1); } else if (i1 - i0 >= n) { i0 = 0; i1 = n - 1; } }
      let best = Infinity, s = 0;
      for (let k = i0; k <= i1; k++) {
        const i = ((k % n) + n) % n, dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], l2 = dx * dx + dz * dz || 1e-9;
        let t = ((x - X[i]) * dx + (z - Z[i]) * dz) / l2;
        const lo = !closed && i === 0 ? -Infinity : 0, hi = !closed && i === n - 1 ? Infinity : 1; t = t < lo ? lo : t > hi ? hi : t;
        const d = (X[i] + dx * t - x) ** 2 + (Z[i] + dz * t - z) ** 2;
        if (d < best) { best = d; s = (i + t) * h; }
      }
      const a = heading(s), p = band.pos(s, 0, _p), dist = Math.sqrt(best); // s runs below 0 or past the length where he stands beyond an open end
      return { s: closed ? wrap(s) : s, side: -(x - p.x) * Math.cos(a) + (z - p.z) * Math.sin(a), dist };
    },
  };
  // every stretch that passes within `within` metres of the spot: more than one at a crossing or on a spiral
  band.strands = (x, z, within) => {
    const out = [], D = (i) => Math.hypot(X[i] - x, Z[i] - z); let i = 0;
    while (i <= n) {
      if (D(i) > within + STEP) { i += Math.max(1, Math.floor((D(i) - within) / h)); continue; }
      let k = i, m = i; while (k <= n && D(k) <= within + STEP) { if (D(k) < D(m)) m = k; k++; }
      const q = band.nearest(x, z, m * h, 1); if (Math.abs(q.side) <= within && !(out.length && closed && Math.abs(band.delta(out[0].s, q.s)) < 1)) out.push(q); i = k + 1;
    }
    return out;
  };
  return band;
}
const _p = {};

// a vw_path part -> its band in the level. $path.pts are metres from the part, turned with it (like path_track)
const kept = new Map();
export function bandSpecOf(part) {
  const pr = part?.props || {}, own = Array.isArray(pr.$path?.pts) && pr.$path.pts.length > 1 ? pr.$path.pts : DEFAULT_BAND;
  const yaw = ((((+part?.rot || 0) * 90 + (+part?.yaw || 0)) * Math.PI) / 180);
  const pts = transformPts(own.map((p) => [p[0], 0, p[p.length - 1]]), Array.isArray(part?.pos) ? part.pos : [0, 0, 0], yaw).map((p) => [p[0], p[2]]);
  return { pts, closed: !!(pr.closed ?? pr.$path?.closed), curve: pr.corners === 'round' ? 'round' : 'smooth', radius: pr.radius };
}
export function bandOf(part) { return keptBand(bandSpecOf(part)); }
export function keptBand(spec) {
  const key = JSON.stringify(spec); let b = kept.get(key);
  if (!b) { b = makeBand(spec); kept.set(key, b); if (kept.size > 40) kept.delete(kept.keys().next().value); }
  return b;
}
export const bandName = (part) => String(part?.props?.name || '').trim();

// ---- movement that follows the bend. A piece's $motion is written as if the path ran straight on from where the piece stands; bendAt lays
// that flat route along the line. -> { to(x, z, out) -> out {x, z, turn: rad}, from(x, z, near?) -> {x, z} }
export function bendAt(band, s, x0, z0) {
  const q = band.nearest(x0, z0, s, 4), s0 = q.s, a = band.heading(s0), tx = Math.sin(a), tz = Math.cos(a), cx = -tz, cz = tx;
  return {
    band, s: s0,
    to(x, z, out = {}) { const dx = x - x0, dz = z - z0, along = s0 + dx * tx + dz * tz; band.pos(along, q.side + dx * cx + dz * cz, out); out.turn = band.heading(band.closed ? along : Math.max(0, Math.min(band.length, along))) - a; return out; },
    from(x, z) {
      let n = null; for (const m of band.strands(x, z, 12)) if (!n || Math.abs(band.delta(s0, m.s)) + 4 * Math.abs(m.side) < Math.abs(band.delta(s0, n.s)) + 4 * Math.abs(n.side)) n = m;
      n ||= band.nearest(x, z); const along = band.delta(s0, n.s), side = n.side - q.side; return { x: x0 + tx * along + cx * side, z: z0 + tz * along + cz * side };
    },
  };
}
// the bend a piece's movement follows: that of the path it stands on, unless its maker switched it off ($motion.bend = false)
export function bendOf(part, parts) {
  const pr = part?.props, on = pr?.$on?.path ? pr.$on : pr?.$band?.path ? pr.$band : null; if (!on || pr.$motion?.bend === false || pr.$motion?.track) return null;
  const path = (parts || []).find((p) => p?.type === BAND_TYPE && bandName(p) === on.path); if (!path) return null;
  const p = part.pos || [0, 0, 0]; return bendAt(bandOf(path), +on.s || 0, +p[0] || 0, +p[2] || 0);
}
