// A small stand-in for terrain/laid.js, for showing a drawn piece by itself in the gallery: a smooth line through points, or a straight one
// between sharp ones, with the same points(gap) and at(s). In the game the real one is used.
const sub = (a, b) => a.map((v, k) => v - b[k]), len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };
export function line(pts, { closed = false, sharp = false } = {}) {
  const n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]), F = [], ends = [0]; let s = 0;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], N = sharp ? 24 : 40; for (let j = i ? 1 : 0; j <= N; j++) { const t = j / N, p = [0, 1, 2].map((k) => (sharp ? b[k] + (c[k] - b[k]) * t : 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); if (F.length) s += len(sub(p, F.at(-1).p)); F.push({ p, s }); } ends.push(s); }
  const place = (x) => { let i = 1; while (i < F.length - 1 && F[i].s < x) i++; const a = F[i - 1], b = F[i], k = (x - a.s) / (b.s - a.s || 1), t = unit(sub((F[i + (k > 0.5)] || b).p, (F[i - 1 - (k < 0.5)] || a).p)); return { p: a.p.map((v, j) => v + (b.p[j] - v) * k), u: [0, 1, 0], t: sharp ? unit(sub(b.p, a.p)) : t, l: unit([t[2], 0, -t[0]]), s: x }; };
  return { upright: true, closed, long: s, at: place, points(gap) { const stops = sharp ? ends : [0, s], out = []; for (let j = 1; j < stops.length; j++) { const d = stops[j] - stops[j - 1], m = Math.max(1, Math.round(d / gap)); for (let i = j > 1 ? 1 : 0; i <= m; i++) { const q = place(stops[j - 1] + d * i / m);
    if (sharp && (i === m || !i) && (closed || (j < stops.length - 1 || i < m) && (j > 1 || i))) { const J = i ? j : j - 1; q.before = place((stops[J] || s) - 0.01).t; q.after = place((J >= stops.length - 1 ? 0 : stops[J]) + 0.01).t; q.t = unit(q.before.map((v, k) => v + q.after[k])); }
    q.closing = closed && j === stops.length - 1 && i === m; out.push(q); } } return out; } };
}
