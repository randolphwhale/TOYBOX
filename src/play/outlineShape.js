// Ground with any outline, as a solid that gravity can go all the way round: Drawn Land, and Path Land with its climb. Like the other
// planets it is a smaller solid (the outline drawn in by r) grown back by r, so that its model, hitbox and pull agree everywhere.
//   poly   the outline, [[x, z], ...] in metres      round   how round its corners are, in metres      h   how thick it is
//   spine  for ground that climbs: [[x, z, how much higher], ...] along its middle
// An outline is kept as straight lines and arcs, not as many short lines, so that the pull turns evenly along a bend.
import { Vector3 as V } from 'three';
import { cleanPoly, polyBounds } from '../terrain/poly.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2, NUDGE = 1e-3, SAG = 0.03, GOLD = 0.6180339887; // SAG: how far a slight bend may be moved to make it round
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

// ---- lines and arcs. A line: { a, b, nx, nz }. An arc: { x, z, r, from, sweep, way }. way: 1 where the land bulges out, -1 where it draws in
const line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, l, nx: (b[1] - a[1]) / l, nz: (a[0] - b[0]) / l }; };
const arc = (x, z, r, from, sweep, way) => ({ x, z, r, from, sweep, way, l: Math.abs(sweep) * r });
const spot = (e, t) => (e.a ? [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t] : [e.x + e.r * Math.cos(e.from + e.sweep * t), e.z + e.r * Math.sin(e.from + e.sweep * t)]);
const outOf = (e, t) => (e.a ? [e.nx, e.nz] : [e.way * Math.cos(e.from + e.sweep * t), e.way * Math.sin(e.from + e.sweep * t)]);
const part = (e, s, t) => (e.a ? line(spot(e, s), spot(e, t)) : arc(e.x, e.z, e.r, e.from + e.sweep * s, e.sweep * (t - s), e.way));
function boxed(e) { if (e.a) { e.box = [Math.min(e.a[0], e.b[0]), Math.min(e.a[1], e.b[1]), Math.max(e.a[0], e.b[0]), Math.max(e.a[1], e.b[1])]; return e; }
  const p = [spot(e, 0), spot(e, 1)]; for (let q = Math.ceil(Math.min(e.from, e.from + e.sweep) / (Math.PI / 2)); q * Math.PI / 2 < Math.max(e.from, e.from + e.sweep); q++) p.push([e.x + e.r * Math.cos(q * Math.PI / 2), e.z + e.r * Math.sin(q * Math.PI / 2)]);
  e.box = [Math.min(...p.map((v) => v[0])), Math.min(...p.map((v) => v[1])), Math.max(...p.map((v) => v[0])), Math.max(...p.map((v) => v[1]))]; return e; }
// Where on it, 0..1, the place nearest to (x, z) is. Beyond its ends: below 0 or above 1
function along(e, x, z) {
  if (e.a) return ((x - e.a[0]) * (e.b[0] - e.a[0]) + (z - e.a[1]) * (e.b[1] - e.a[1])) / (e.l * e.l || 1);
  const mid = e.from + e.sweep / 2; return 0.5 + wrap(Math.atan2(z - e.z, x - e.x) - mid) / e.sweep;
}
// Every corner made round. least(turn): the radius it should have at least.
function rounded(points, least) {
  const n = points.length, out = [], len = (i) => Math.hypot(points[(i + 1) % n][0] - points[i][0], points[(i + 1) % n][1] - points[i][1]), cuts = points.map((b, i) => {
    const a = points[(i - 1 + n) % n], c = points[(i + 1) % n], l1 = len((i - 1 + n) % n), l2 = len(i), u = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], v = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), k = Math.tan(Math.abs(turn) / 2); if (Math.abs(turn) < 1e-4 || k > 1e3) return { t: 0 };
    const want = Math.max(least(turn), SAG / (1 / Math.cos(turn / 2) - 1)), t = Math.min(want * k, 0.5 * Math.min(l1, l2)), r = t / k, way = turn > 0 ? 1 : -1, p = [b[0] - u[0] * t, b[1] - u[1] * t], x = p[0] - u[1] * r * way, z = p[1] + u[0] * r * way;
    return { t, arc: r > 1e-6 && arc(x, z, r, Math.atan2(p[1] - z, p[0] - x), turn, way), end: [b[0] + v[0] * t, b[1] + v[1] * t], start: p }; });
  for (let i = 0; i < n; i++) { const c = cuts[i], d = cuts[(i + 1) % n]; if (c.arc) out.push(c.arc); const a = c.end || points[i], b = d.start || points[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) out.push(line(a, b)); }
  return out;
}
// Where two of them cross: [t on e, t on f], ...
function crossings(e, f) {
  const out = [], put = (x, z) => { const s = along(e, x, z), t = along(f, x, z); if (s > -1e-7 && s < 1 + 1e-7 && t > -1e-7 && t < 1 + 1e-7) out.push([s, t]); };
  if (e.box[0] > f.box[2] + 1e-6 || f.box[0] > e.box[2] + 1e-6 || e.box[1] > f.box[3] + 1e-6 || f.box[1] > e.box[3] + 1e-6) return out;
  if (e.a && f.a) { const ex = e.b[0] - e.a[0], ez = e.b[1] - e.a[1], fx = f.b[0] - f.a[0], fz = f.b[1] - f.a[1], k = ex * fz - ez * fx;
    if (Math.abs(k) < 1e-9 * e.l * f.l) { if (Math.abs((f.a[0] - e.a[0]) * e.nx + (f.a[1] - e.a[1]) * e.nz) < 1e-6) for (const p of [e.a, e.b, f.a, f.b]) put(...p); return out; }
    const s = ((f.a[0] - e.a[0]) * fz - (f.a[1] - e.a[1]) * fx) / k; put(e.a[0] + ex * s, e.a[1] + ez * s); return out; }
  if (e.a || f.a) { const g = e.a ? e : f, c = e.a ? f : e, s = along(g, c.x, c.z), p = spot(g, s), d = Math.hypot(p[0] - c.x, p[1] - c.z); if (d > c.r) return out; const h = Math.sqrt(c.r * c.r - d * d) / g.l; for (const w of [-h, h]) put(...spot(g, s + w)); return out; }
  const dx = f.x - e.x, dz = f.z - e.z, d = Math.hypot(dx, dz); if (d < 1e-9 || d > e.r + f.r || d < Math.abs(e.r - f.r)) return out;
  const a = (d * d + e.r * e.r - f.r * f.r) / (2 * d), h = Math.sqrt(Math.max(0, e.r * e.r - a * a)), x = e.x + dx * a / d, z = e.z + dz * a / d; put(x - dz * h / d, z + dx * h / d); put(x + dz * h / d, z - dx * h / d); return out;
}
// Cut at every crossing, and only those parts kept that keep(x, z, nx, nz) says belong to the edge
function trimmed(all, keep) {
  const cuts = all.map((e) => (boxed(e), [0, 1])), out = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) for (const [s, t] of crossings(all[i], all[j])) { cuts[i].push(s); cuts[j].push(t); }
  all.forEach((e, i) => {
    const at = cuts[i].map((t) => clamp(t, 0, 1)).sort((a, b) => a - b); let from = null, was = 0;
    for (let k = 1; k < at.length; k++) { if ((at[k] - was) * e.l < 1e-5 && k < at.length - 1) continue; const m = (was + at[k]) / 2, on = (at[k] - was) * e.l > 1e-6 && keep(...spot(e, m), ...outOf(e, m)); if (on && from === null) from = was; if (!on && from !== null) { out.push(boxed(part(e, from, was))); from = null; } was = at[k]; }
    if (from !== null) out.push(boxed(part(e, from, 1)));
  }); return out;
}
// The nearest place on all of them: fills out with { d, x, z, e, t }. most: no use for one further off than this
function nearest(all, x, z, out, most = Infinity) {
  let best = most * most; out.d = most; out.e = null;
  for (const e of all) {
    const b = e.box, bx = x < b[0] ? b[0] - x : x > b[2] ? x - b[2] : 0, bz = z < b[1] ? b[1] - z : z > b[3] ? z - b[3] : 0; if (bx * bx + bz * bz >= best) continue;
    const raw = along(e, x, z), t = clamp(raw, 0, 1), p = spot(e, t), g = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (g < best) { best = g; out.e = e; out.t = t; out.raw = raw; out.x = p[0]; out.z = p[1]; }
  }
  out.d = Math.sqrt(best); return out;
}
// The same answer, quicker, for an edge that is asked again and again: a grid that remembers, for each of its squares, which few can be
// the nearest there. It reaches a good way beyond the edge
function finder(all) {
  if (all.length < 5) return (x, z, out) => nearest(all, x, z, out);
  const lo = [0, 1].map((k) => Math.min(...all.map((e) => e.box[k]))), hi = [2, 3].map((k) => Math.max(...all.map((e) => e.box[k]))), room = Math.max(4, (hi[0] - lo[0] + hi[1] - lo[1]) / 6), x0 = lo[0] - room, z0 = lo[1] - room, W = hi[0] + room - x0, D = hi[1] + room - z0, step = Math.max(0.5, Math.max(W, D) / 64), n = Math.ceil(W / step), m = Math.ceil(D / step), cells = new Array(n * m), one = {};
  return (x, z, out) => {
    const i = Math.floor((x - x0) / step), j = Math.floor((z - z0) / step); if (!(i >= 0 && j >= 0 && i < n && j < m)) return nearest(all, x, z, out);
    let few = cells[j * n + i]; if (!few) { const cx = x0 + (i + 0.5) * step, cz = z0 + (j + 0.5) * step, far = nearest(all, cx, cz, one).d + step * 1.4143; few = cells[j * n + i] = all.filter((e) => nearest([e], cx, cz, one).d <= far); }
    return nearest(few, x, z, out);
  };
}
// The same edge as many short lines: closed rings of [x, z, nx, nz], in order. far: how far a line may lie from its arc
export function ringsOf(all, far = 0.01, long = Infinity) {
  const left = new Set(all), out = []; while (left.size) { let e = left.values().next().value; const ring = [], start = spot(e, 0);
    for (;;) { left.delete(e); const n = Math.max(1, Math.ceil(e.l / long), e.a ? 1 : Math.ceil(Math.abs(e.sweep) / Math.min(0.5, Math.sqrt(8 * far / Math.max(e.r, 1e-3))))); for (let i = 0; i <= n; i++) ring.push([...spot(e, i / n), ...outOf(e, i / n)]);
      const p = spot(e, 1); let next = null, best = 0.02; for (const f of left) { const q = spot(f, 0), g = Math.hypot(q[0] - p[0], q[1] - p[1]); if (g < best) { best = g; next = f; } } if (!next || Math.hypot(start[0] - p[0], start[1] - p[1]) < best) break; e = next; }
    out.push(ring); } return out;
}
const areaOf = (ring) => ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const pieces = (all) => ringsOf(all, 0.05).filter((r) => areaOf(r) > 1e-4).length;
function winding(rings) { return (x, z) => { let w = 0; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i]; if ((a[1] <= z) !== (b[1] <= z)) { const k = (b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1]); if (b[1] > a[1] ? k > 0 : k < 0) w += b[1] > a[1] ? 1 : -1; } } return w; }; }
// The outline itself, round corners and all. Where it runs over itself (a tight bend, a whole loop) only its outside is left
function edgeOf(poly, round, inner) {
  const raw = rounded(cleanPoly(poly), (turn) => (turn > 0 ? round : Math.max(round, inner))), ring = []; for (const e of raw) for (const p of ringsOf([e], 1e-4)[0]) ring.push(p); const w = winding([ring]), n = 1e-3;
  const all = trimmed(raw, (x, z, nx, nz) => !!w(x - nx * n, z - nz * n) && !w(x + nx * n, z + nz * n)), rings = ringsOf(all, 1e-4);
  // an inner corner that is still sharp is an arc of no size
  const ends = all.map((e) => [e, ...spot(e, 0), ...outOf(e, 0)]), sharp = []; for (const e of all) { const p = spot(e, 1), [ux, uz] = outOf(e, 1), next = ends.find((f) => f[0] !== e && Math.hypot(f[1] - p[0], f[2] - p[1]) < 1e-3); if (!next) continue; const turn = Math.atan2(ux * next[4] - uz * next[3], ux * next[3] + uz * next[4]); if (turn < -1e-3) sharp.push(arc(p[0], p[1], 0, Math.atan2(-uz, -ux), turn, -1)); }
  return { all, sharp, inside: winding(rings) };
}
// Drawn in by r
function drawnIn({ all, sharp, inside }, r) {
  const raw = [], near = {}; for (const e of [...all, ...sharp]) { if (e.a) raw.push(line([e.a[0] - e.nx * r, e.a[1] - e.nz * r], [e.b[0] - e.nx * r, e.b[1] - e.nz * r])); else { const R = e.r - e.way * r; if (R > 1e-5) raw.push(arc(e.x, e.z, R, e.from, e.sweep, e.way)); } }
  return trimmed(raw, (x, z) => !!inside(x, z) && nearest(all, x, z, near, r + 1).d > r - 2e-4);
}

// How much higher the ground is, all along its spine: at(x, z, out) -> out { y, gx, gz }: the height there, and how it rises along x and z.
// The heights near a place are averaged, by how near they are (wide: how wide the ground is). So there is no fold in it on the inside of a
// tight bend, where the nearest place on the spine leaps from one side of the bend to the other.
function climbOf(spine, wide) {
  const at = [0]; for (let i = 1; i < spine.length; i++) at.push(at[i - 1] + Math.hypot(spine[i][0] - spine[i - 1][0], spine[i][1] - spine[i - 1][1]));
  const long = at.at(-1), soft = Math.max(Math.min(wide * 0.2, long / 12), long / 40), n = Math.ceil(long / soft / 0.9), X = new Float64Array(n + 1), Z = new Float64Array(n + 1), Y = new Float64Array(n + 1), gaps = new Float64Array(n + 1), k = 1 / (2 * soft * soft);
  for (let i = 0, j = 0; i <= n; i++) { const s = long * i / n; while (j < spine.length - 2 && at[j + 1] < s) j++; const t = (s - at[j]) / (at[j + 1] - at[j] || 1), a = spine[j], b = spine[j + 1], m = (q) => a[q] + (b[q] - a[q]) * t; X[i] = m(0); Z[i] = m(1); Y[i] = m(2); }
  let base = 0, more = 1;
  const climb = (x, z, out) => {
    let least = Infinity; for (let i = 0; i <= n; i++) { const g = gaps[i] = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (g < least) least = g; }
    let W = 0, y = 0, sx = 0, sz = 0, yx = 0, yz = 0; for (let i = 0; i <= n; i++) { const e = (gaps[i] - least) * k; if (e > 16) continue; const w = Math.exp(-e), h = w * Y[i]; W += w; y += h; sx += w * X[i]; sz += w * Z[i]; yx += h * X[i]; yz += h * Z[i]; }
    y /= W; const c = more * 2 * k / W; out.y = base + y * more; out.gx = (yx - y * sx) * c; out.gz = (yz - y * sz) * c; return out;
  };
  const lo = climb(X[0], Z[0], {}).y, hi = climb(X[n], Z[n], {}).y; if (Math.abs(hi - lo) > 1e-6) { more = (Y[n] - Y[0]) / (hi - lo); base = Y[0] - lo * more; } // it still starts and ends as high as it should
  return climb;
}

// planet: true for one that Lad walks all the way round, with every edge rounded, 'sharp' for the pull round one that kept its own edges
export function outlineShape(poly, h, { round = 0, spine = null, planet = true } = {}) {
  poly = cleanPoly(poly); const box = polyBounds(poly), rise = spine ? Math.max(...spine.map((p) => p[2])) : 0, up = {}, sec = () => Math.hypot(1, up.gx, up.gz), climb = rise ? climbOf(spine, Math.abs(areaOf(poly)) / spine.reduce((l, p, i) => l + (i ? Math.hypot(p[0] - spine[i - 1][0], p[1] - spine[i - 1][1]) : 0), 0)) : null;
  // ground that climbs is thinner across than it is high: by so much where it is steepest
  const lean = climb ? Math.max(...[...poly, ...spine].map(([x, z]) => (climb(x, z, up), sec()))) : 1, short = Math.min(h / lean, box.w, box.d), size = [box.w, h + rise, box.d], at = [(box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2];
  let r = planet === true ? Math.min(Math.max(short * 0.25, 1.2), short * 0.3) : Math.min(planet === 'sharp' ? 0.6 : 0.22, short * 0.2); const edge = edgeOf(poly, round, planet === true ? Math.max(1, r) : r); let inner;
  for (let i = 0; i < 24; i++) { const most = drawnIn(edge, r * 1.5); if (most.length && pieces(most) === 1) break; r *= 0.85; } inner = drawnIn(edge, r); const find = finder(inner); // never so much that a narrow part comes to nothing
  const near = {}, steep = climb && lean > 1.4 && spine.map((p, i) => { const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0], p[1], (b[1] - a[1]) / l, (a[0] - b[0]) / l]; }), lo = r, hi = h - r;
  // from the inner outline: near.d, negative inside it, and near.nx, near.nz, the way out
  const plan = (x, z) => { find(x, z, near); const [nx, nz] = outOf(near.e, near.t), dx = x - near.x, dz = z - near.z, out = Math.abs(near.raw - near.t) * near.e.l > 1e-3 || dx * nx + dz * nz > 0; if (out && near.d > 1e-7) { near.nx = dx / near.d; near.nz = dz / near.d; } else { near.nx = nx; near.nz = nz; } if (!out) near.d = -near.d; return near; };
  const into = (x, z, p) => { plan(x, z); if (near.d > 0) { p[0] = near.x; p[1] = near.z; } else { p[0] = x; p[1] = z; } }, p = [0, 0];
  function core(v, out = new V()) {
    if (!climb) {
      plan(v.x, v.z); const y = clamp(v.y, lo, hi); if (near.d > 0) return out.set(near.x, y, near.z); if (y !== v.y) return out.set(v.x, y, v.z);
      const top = hi - v.y, low = v.y - lo; if (-near.d < Math.min(top, low)) return out.set(v.x - near.nx * NUDGE, v.y, v.z - near.nz * NUDGE); return out.set(v.x, v.y - (top <= low ? NUDGE : -NUDGE), v.z);
    }
    into(v.x, v.z, p); const deep = near.d, nx = near.nx, nz = near.nz; climb(p[0], p[1], up); const k = sec(), top = up.y + h - r * k, low = Math.min(top, up.y + r * k);
    if (v.y <= top && v.y >= low) { if (deep > 0) return out.set(p[0], v.y, p[1]); const a = (top - v.y) / k, b = (v.y - low) / k; if (-deep < Math.min(a, b)) return out.set(v.x - nx * NUDGE, v.y, v.z - nz * NUDGE); const w = (a <= b ? NUDGE : -NUDGE) / k; return out.set(v.x + up.gx * w, v.y - w, v.z + up.gz * w); }
    const side = v.y > top ? 1 : -1; let y = side > 0 ? top : low;
    if (steep) { // the nearest place may be well up or down the slope: look all along it, and then closer and closer
      const at = (i) => { const j = Math.min(steep.length - 2, Math.floor(i)), t = i - j, [a, b] = [steep[j], steep[j + 1]], m = (k) => a[k] + (b[k] - a[k]) * t, l = (v.x - m(0)) * m(2) + (v.z - m(1)) * m(3); into(m(0) + m(2) * l, m(1) + m(3) * l, p); climb(p[0], p[1], up); y = up.y + (side > 0 ? h - r * sec() : r * sec()); return (p[0] - v.x) ** 2 + (y - v.y) ** 2 + (p[1] - v.z) ** 2; };
      let best = Infinity, i0 = 0; for (let i = 0; i < steep.length; i++) { const g = at(i); if (g < best) { best = g; i0 = i; } }
      let a = Math.max(0, i0 - 1), b = Math.min(steep.length - 1, i0 + 1), c = b - (b - a) * GOLD, d = a + (b - a) * GOLD, gc = at(c), gd = at(d); for (let i = 0; i < 26; i++) { if (gc < gd) { b = d; d = c; gd = gc; c = b - (b - a) * GOLD; gc = at(c); } else { a = c; c = d; gc = gd; d = a + (b - a) * GOLD; gd = at(d); } } at((a + b) / 2);
      return out.set(p[0], y, p[1]);
    }
    // slide along the slope to the place that lies straight below
    for (let i = 0; i < 12; i++) { const g2 = up.gx * up.gx + up.gz * up.gz, dx = p[0] - v.x + (y - v.y) * up.gx, dz = p[1] - v.z + (y - v.y) * up.gz, along = g2 > 1e-12 ? (dx * up.gx + dz * up.gz) / g2 * (1 - 1 / (1 + g2)) : 0, x0 = p[0], z0 = p[1]; { const ease = i < 8 ? 1 : 0.5; into(x0 + (up.gx * along - dx) * ease, z0 + (up.gz * along - dz) * ease, p); } climb(p[0], p[1], up); y = up.y + (side > 0 ? h - r * sec() : r * sec()); if (Math.abs(p[0] - x0) + Math.abs(p[1] - z0) < 2e-4) break; }
    return out.set(p[0], y, p[1]);
  }
  const c = new V(), v = new V(), gap = (y) => { v.y = y; return core(v, c).distanceTo(v) - r; };
  // straight down through it: [top, bottom] in metres, null beside it. only: 0 for just the top, 1 for just the bottom
  function column(x, z, only) {
    plan(x, z); const e = near.d; if (e >= r) return null; const less = e > 0 ? r - Math.sqrt(r * r - e * e) : 0; if (!climb) return [h - less, less]; v.set(x, 0, z);
const down = (y, way) => { for (let i = 0; i < 30; i++) { const g = gap(y); if (Math.abs(g) < 2e-5) break; y += way * g / Math.max(0.15, Math.abs(v.y - c.y) / (g + r)); } return y; }; into(x, z, p); climb(p[0], p[1], up); const k = sec(), y0 = up.y, over = e > 0 ? r * k : 0;
    return [only === 1 ? 0 : down(y0 + h + over, -1), only === 0 ? 0 : down(y0 - over, 1)];
  }
  // at least how far off the surface is, quickly told, for a place well outside. 0 near it
  const about = climb && ((v) => { const e = Math.max(v.y - size[1], -v.y, plan(v.x, v.z).d - r); return e > 0.5 ? e : 0; });
  return { kind: 'drawn', about, size, at, r, rad: () => r, core, column, plan, inner, climb, height: h, drawn: { poly, spine, round } };
}
// The usual outline, for a piece that has none of its own yet
export const ISLAND = [[5, 0.4], [3.6, 3], [0.6, 4.2], [-2.4, 3.4], [-4.8, 1.4], [-4.4, -1.8], [-1.6, -3.6], [1.6, -4.2], [4.2, -2.6]];
// An outline with its middle at 0, 0, as wide and as deep as it is told. spine: its heights are shares of the whole height
export function fitted(poly, [w, h, d], spine = null) {
  const own = cleanPoly(poly) || ISLAND, b = polyBounds(own), x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2, to = (p) => [(p[0] - x) * w / b.w, (p[1] - z) * d / b.d];
  const line = Array.isArray(spine) && spine.length > 1 && spine.every((p) => Array.isArray(p) && p.length > 2 && p.every(Number.isFinite)) ? spine.map((p) => [...to(p), clamp(p[2], 0, 0.95) * h]) : null, rise = line ? Math.max(...line.map((p) => p[2])) : 0;
  return { poly: own.map(to), spine: rise > 1e-3 ? line : null, h: h - rise };
}
const kept = new WeakMap(); // by the outline's own list: the last few shapes made from it
export function keptShape(of, key, make) { if (!of) return make(); let list = kept.get(of); if (!list) kept.set(of, list = new Map()); let s = list.get(key); if (!s) { if (list.size > 7) list.delete(list.keys().next().value); list.set(key, s = make()); } return s; }
export const drawnShape = (size, planet, { poly, cornerR = 1, spine = null } = {}) => keptShape(Array.isArray(poly) ? poly : ISLAND, [size, cornerR, planet, spine].join('|'), () => { const f = fitted(poly, size, spine); return outlineShape(f.poly, f.h, { round: +cornerR || 0, spine: f.spine, planet }); });
