// The Road's shape (parts/road.js), as plain numbers: no three.js, no level. Everything that draws a road, stands on it or drives along it
// asks here, so that the three can't disagree.
//
//   lineOf(props, { scale, place, before, after }) -> line    the drawn points as one smooth line, with its way up, its lean and its width
//   layRoads(lines) -> lines     finds where roads run into themselves or each other, and shares the ground out between them
//   pointOn(line, s, u, out) -> { p, n, t, l, own }   the surface s metres along and u metres to the left
//   footOn(line, p, reach) -> { s, u, up, d } | null  the place of the line that p lies beside
//   rimsOf(line) -> [[{ p, out, up, free, ... }]]     the edges of what is left of it, all the way round
//   slabs(line) -> [{ tris, min, max }]               the solid, in stretches short enough to be one column of ground each
//
// How any path comes out right. A road is a row of cross-sections. Where the bend is tighter than the road is wide, or the road crosses
// itself, cross-sections run over one another; drawn like that they flicker, fold and tear. So each cross-section only keeps the part that is
// really its own: a spot belongs to the stretch it lies deepest in. What is left meets exactly, with
// both sides at one height. Roads at clearly different heights are a bridge, and leave each other alone.
export const LOOKS = ['tarmac', 'path', 'rainbow'];
export const LEAST = 1, MOST = 64; // metres wide
export const BEVEL = [0.03, 0.12]; // metres in from the edge where a carpet's top rounds over
const DEG = Math.PI / 180, STEP = 2, BEND = 5 * DEG; // the cross-sections: at most so far apart, and so much of a bend
// ---- a rounded end: over its last metres the road draws in to a broad, soft tip. h: half its width, deep: how many metres that takes, e: metres to the tip
const TIP = 2.4, TIPS = [0.2, 0.35, 0.5, 0.63, 0.75, 0.85, 0.93, 1]; // (how square it is; gfx/roadLook.js paints with the same curve)
export const tipHalf = (h, deep, e) => (e >= deep ? h : h * Math.max(TIPS[0], (1 - ((deep - Math.max(0, e)) / deep) ** TIP) ** (1 / TIP)));
// how far in from its edge a spot lies, u metres from the middle
export function tipEdge(h, deep, e, u) { const a = Math.max(Math.abs(u) / h, 1e-3), b = Math.max(0, (deep - e) / deep); if (!b) return h - Math.abs(u); const g = (a ** TIP + b ** TIP) ** (1 / TIP); return (1 - g) / Math.hypot((a / g) ** (TIP - 1) / h, (b / g) ** (TIP - 1) / deep); }
// the same the other way round: where a line runs d metres in from the edge, as metres in from the cross-section's own end
export function tipIn(q, d) { const t = q.tip; if (!t) return d; let x = 0, y = Math.min(q.hi, -q.lo); if (tipEdge(t.h, t.deep, t.e, 0) <= d) return y; const all = y; for (let i = 0; i < 18; i++) { const m = (x + y) / 2; if (tipEdge(t.h, t.deep, t.e, m) > d) x = m; else y = m; } return all - x; }
// The rounded end that a spot s metres along lies in, or null. An end that runs into another road stays as it is, but for an unpaved path that reaches
// so far into it that its tip is hidden: its corners would stick out beside the other road
export function tipAt(L, s) { if (!L.tips) return null; for (const k of [0, 1]) { const t = L.tips[k], e = k ? L.long - s : s; if (t && (L.open?.[k] !== false || t.within) && e < t.deep - 1e-9) return { e, deep: t.deep, h: t.h, k }; } return null; }
const halfAt = (L, s, h) => { const t = tipAt(L, s); return t ? Math.min(h, tipHalf(t.h, t.deep, t.e)) : h; };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d), ease = (t) => t * t * (3 - 2 * t);
const turned = (v, axis, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(axis, v), k = dot(axis, v) * (1 - c); return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k]; };

export const START = [[1, 0.15, -16], [-2.5, 0.15, -5.5], [2.5, 0.15, 5.5], [-1, 0.15, 16]];
export function cleanPts(pts) {
  const out = [];
  if (Array.isArray(pts)) for (const q of pts) { if (!Array.isArray(q)) continue; const p = [+q[0], +q[1], +q[2]]; if (!p.every(Number.isFinite)) continue; out.push(p); if (out.length >= 1024) break; }
  return out;
}

// ---- the line itself: through every point, never looping between two of them (a centripetal Catmull-Rom curve)
function curve(p0, p1, p2, p3, t) {
  const k = (a, b) => Math.max(1e-4, Math.sqrt(len(sub(b, a)))), t1 = k(p0, p1), t2 = t1 + k(p1, p2), t3 = t2 + k(p2, p3), u = t1 + (t2 - t1) * t, L = (a, b, x, y) => mix(a, b, (u - x) / (y - x));
  const A = L(p0, p1, 0, t1), B = L(p1, p2, t1, t2), C = L(p2, p3, t2, t3); return L(L(A, B, 0, t2), L(B, C, t1, t3), t1, t2);
}
// before, after: a point that the line comes from or goes on to, on the road that it is joined to there
// sharp: which of the points are corners; the line comes in straight and leaves straight there. mid(a, b) -> a place in between, or null: over a planet
export function fineLine(pts, closed, before, after, { sharp = null, mid = null } = {}) {
  const list = []; pts.forEach((p, i) => { list.push({ p, own: true, sharp: !!sharp?.[i] }); const b = pts[i + 1] || (closed ? pts[0] : null); if (!mid || !b) return; const into = (a, c, deep) => { const m = deep && mid(a, c); if (!m) return; into(a, m, deep - 1); list.push({ p: m }); into(m, c, deep - 1); }; into(p, b, 3); });
  const m = list.length, n = closed ? m : m - 1, get = (i) => list[((i % m) + m) % m], back = (a, b) => sub(mul(a, 2), b);
  const P = [], nodes = []; for (let i = 0; i < n; i++) { const A = get(i), B = get(i + 1), a = A.p, b = B.p, a0 = A.sharp ? back(a, b) : closed || i > 0 ? get(i - 1).p : before || back(a, b), b1 = B.sharp ? back(b, a) : closed || i + 2 < m ? get(i + 2).p : after || back(b, a), k = clamp(Math.ceil(len(sub(b, a)) / 0.12), 4, 1200);
    if (A.own) nodes.push(P.length); for (let j = 0; j < k; j++) P.push(m === 2 && !before && !after ? mix(a, b, j / k) : curve(a0, a, b, b1, j / k)); }
  nodes.push(P.length); P.push([...get(n).p]); const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + len(sub(P[i], P[i - 1])));
  return { P, S, nodeS: nodes.map((i) => S[i]) };
}

// props: pts, closed, width, nodes [{ w, change: 'taper' | 'abrupt', taper, bank, spin, sharp }], autoBank, thick, look, lay, rail...
//   w: how wide the stretch is that begins at this point (left out: as wide as the one before it... of the whole road's width)
// place: (p) -> p, where the piece stands in the level (metres in, metres out). seat: (p, t) -> { p, u }: the ground there, for a carpet
export function lineOf(props = {}, { scale = [1, 1, 1], place = (p) => p, before = null, after = null, seat = null, mid = null } = {}) {
  let pts = cleanPts(props.pts); if (pts.length < 2) pts = START;
  const nodes = pts.map((_, i) => (props.nodes?.[i] && typeof props.nodes[i] === 'object' ? props.nodes[i] : {}));
  const kept = []; pts = pts.map((p) => place([p[0] * scale[0], p[1] * scale[1], p[2] * scale[2]])); pts.forEach((p, i) => { const l = kept.at(-1); if (l === undefined || len(sub(p, pts[l])) > 0.05) kept.push(i); });
  if (props.closed && kept.length > 2 && len(sub(pts[kept[0]], pts[kept.at(-1)])) < 0.05) kept.pop();
  if (kept.length < 2) { kept.length = 0; pts = START.map((p) => place(p)); kept.push(...pts.keys()); }
  const list = kept.map((i) => pts[i]), info = kept.map((i) => nodes[i] || {}), closed = !!props.closed && list.length > 2, m = list.length;
  const { P, S, nodeS } = fineLine(list, closed, before, after, { sharp: info.map((q) => q.sharp === true), mid }), long = S.at(-1), base = clamp(num(+props.width, 10), LEAST, MOST), runs = closed ? m : m - 1;
  const wide = Array.from({ length: runs }, (_, i) => clamp(num(info[i].w, base), LEAST, MOST));
  // ---- how wide it is: each stretch has its own width, and each point where that changes says how
  const changes = []; for (let i = closed ? 0 : 1; i < runs; i++) { const a = wide[(i + runs - 1) % runs], b = wide[i]; if (Math.abs(a - b) < 0.01) continue; const prev = i ? nodeS[i] - nodeS[i - 1] : long - nodeS[runs - 1], next = nodeS[i + 1] - nodeS[i], half = info[i].change === 'abrupt' ? 0 : Math.max(0.5, num(info[i].taper, Math.max(8, Math.abs(a - b) * 2))) / 2;
    changes.push({ s: nodeS[i], a, b, half: Math.min(half, prev / 2, next / 2), wrap: i === 0 }); }
  const widthAt = (s, after) => { for (const c of changes) for (const at of c.wrap ? [0, long] : [c.s]) { if (c.half ? Math.abs(s - at) < c.half : false) return c.a + (c.b - c.a) * ease((s - at + c.half) / (2 * c.half)); if (!c.half && Math.abs(s - at) < 1e-6) return after ? c.b : c.a; } let i = 0; while (i < runs - 1 && nodeS[i + 1] <= s + (after ? 1e-6 : -1e-6)) i++; return wide[i]; };
  // ---- where the cross-sections go: closer together in a bend, and one at every spot where something begins
  const T = P.map((_, i) => { let a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; if (closed && (i === 0 || i === P.length - 1)) { a = P[P.length - 2]; b = P[1]; } return norm(sub(b, a)); });
  // Turning back sharply while it climbs, the line itself stands on end for a moment. The road goes round that corner, not over the top of it
  for (let i = 1; i < T.length; i++) { if (Math.abs(T[i][1]) < 0.6) continue; const a = i - 1; while (i < T.length && Math.abs(T[i][1]) >= 0.6) i++; if (i >= T.length || S[i] - S[a] > TIGHT || Math.abs(T[a][1]) >= 0.6) continue;
    const A = Math.atan2(T[a][0], T[a][2]); let by = Math.atan2(T[i][0], T[i][2]) - A; by = Math.atan2(Math.sin(by), Math.cos(by)); if (Math.abs(by) < 1.2) continue;
    for (let j = a + 1; j < i; j++) { const t = (S[j] - S[a]) / (S[i] - S[a]), y = T[a][1] + (T[i][1] - T[a][1]) * t, k = Math.sqrt(1 - y * y); T[j] = [Math.sin(A + by * t) * k, y, Math.cos(A + by * t) * k]; } }
  const marks = new Set([0, long]); for (const c of changes) for (const at of c.wrap ? [0, long] : [c.s]) for (const d of c.half ? [-c.half, 0, c.half] : [0]) if (at + d > 1e-6 && at + d < long - 1e-6) marks.add(at + d);
  if (props.lay === 'carpet') for (const s of [0, long, ...changes.filter((c) => !c.half).map((c) => c.s)]) for (const d of BEVEL) for (const at of [s - d, s + d]) if (at > 1e-6 && at < long - 1e-6 && !(closed && (s === 0 || s === long))) marks.add(at);
  // ---- its ends: straight across, or rounded; the whole road's choice, or the end point's own
  const tips = closed ? null : [0, 1].map((k) => { const own = info[k ? m - 1 : 0].end; if ((own || props.ends) !== 'round') return null; const h = widthAt(k ? long : 0, !k) / 2; return { h, deep: Math.min(h * 0.62, long * 0.45) }; });
  tips?.forEach((t, k) => { if (t) for (const x of TIPS) { const e = t.deep * (1 - (1 - x ** TIP) ** (1 / TIP)); if (e > 0.02 && x > TIPS[0]) marks.add(k ? long - e : e); } });
  const must = [...marks]; let bend = 0, from = 0; for (let i = 1; i < P.length; i++) { bend += Math.acos(clamp(dot(T[i], T[i - 1]), -1, 1)); if (bend > BEND || S[i] - from > STEP) { if (!must.some((s) => Math.abs(s - S[i]) < 0.3)) marks.add(S[i]); bend = 0; from = S[i]; } } // (never two almost at one place: which way it turns between them would be guesswork)
  info.forEach((q, i) => { if (!q.spin || i >= runs || props.lay === 'carpet') return; const a = nodeS[i], b = nodeS[i + 1]; for (let k = 1; k < 90; k++) marks.add(a + (b - a) * k / 90); });
  const spots = [...marks].sort((a, b) => a - b).filter((s, i, all) => i === 0 || s - all[i - 1] > 0.02 || s === long || changes.some((c) => Math.abs(c.s - s) < 1e-9)), out = [];
  let k = 0; const fine = (s) => { while (k < S.length - 2 && S[k + 1] < s) k++; while (k > 0 && S[k] > s) k--; const t = clamp((s - S[k]) / Math.max(1e-9, S[k + 1] - S[k]), 0, 1); return { p: mix(P[k], P[k + 1], t), t: norm(mix(T[k], T[k + 1], t)) }; };
  for (const s of spots) { const f = fine(s), at = { s, p: f.p, t: f.t, h: widthAt(s, s < long) / 2 }; out.push(at); const c = changes.find((q) => !q.half && !q.wrap && Math.abs(q.s - s) < 1e-6); if (c) { at.h = c.a / 2; out.push({ ...at, h: c.b / 2 }); } }
  // A corner so sharp that the line turns on the spot: the road goes round it like a fan
  for (let i = out.length - 1; i > 0; i--) { const a = out[i - 1], b = out[i], by = Math.acos(clamp(dot(a.t, b.t), -1, 1)); if (by < BEND * 1.6 || Math.abs(a.h - b.h) > 1e-6 && b.s - a.s < 1e-6) continue; let x = cross(a.t, b.t); if (len(x) < 0.02) x = [0, 1, 0]; x = norm(x); const n = Math.ceil(by / BEND);
    out.splice(i, 0, ...Array.from({ length: n - 1 }, (_, j) => { const t = (j + 1) / n; return { s: a.s + (b.s - a.s) * t, p: mix(a.p, b.p, t), t: norm(turned(a.t, x, by * t)), h: a.h + (b.h - a.h) * t }; })); }
  const line = { at: out, long, closed, look: LOOKS.includes(props.look) ? props.look : 'tarmac', carpet: props.lay === 'carpet', thick: clamp(num(+props.thick, 0.5), 0.2, 16), nodeS, runs, steps: [], tips: tips?.some(Boolean) ? tips : null };
  for (const c of changes) if (!c.half) for (const s of c.wrap ? [0, long] : [c.s]) line.steps.push({ s, a: c.a / 2, b: c.b / 2 });
  if (seat) seated(line, seat); else upright(line);
  if (!line.carpet) lean(line, info, clamp(num(+props.autoBank, 0), 0, 100) / 100, nodeS);
  for (const q of out) { q.lo = -q.h; q.hi = q.h; q.dl = q.dh = 0; }
  return line;
}
const TIGHT = 4; // metres: what goes over the top in less is a sharp corner and no loop
// Which way is up along it: as level as it can be. A loop carries its up right round with it, and what comes out of one upside down stays so
function upright(line) {
  const { at, closed } = line, n = at.length, level = (t) => { const y = 1 - t[1] * t[1]; return y < 1e-4 ? null : norm([-t[0] * t[1], y, -t[2] * t[1]]); };
  // Where it stands on end, "level" means nothing: from the foot of the climb to where it lies again the lean is shared out evenly instead
  const loose = at.map(() => false); at.forEach((q, i) => { if (Math.abs(q.t[1]) < 0.9) return; for (const way of [-1, 1]) for (let j = i; at[j] && !(loose[j] && j !== i) && Math.abs(at[j].t[1]) > 0.35; j += way) loose[j] = true; });
  let u = null, steep = 0, by = 0, last = -1; const turn = new Float64Array(n);
  at.forEach((q, i) => {
    if (!i) u = level(q.t) || norm(cross(q.t, Math.abs(q.t[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]));
    else { const a = at[i - 1].t, x = cross(a, q.t), s = len(x); if (s > 1e-9) u = turned(u, mul(x, 1 / s), Math.atan2(s, dot(a, q.t))); u = norm(sub(u, mul(q.t, dot(u, q.t)))); }
    q.u = u; if (Math.abs(q.t[1]) > 0.7 && i) steep += q.s - at[i - 1].s; let to = loose[i] ? null : level(q.t);
    if (to) { const now = turned(u, q.t, by); if (dot(to, now) < 0 && !(steep && steep < TIGHT)) to = mul(to, -1); by += Math.atan2(dot(cross(now, to), q.t), dot(now, to)); steep = 0;
      for (let j = last + 1; j < i; j++) turn[j] = last < 0 ? by : turn[last] + (by - turn[last]) * ease((at[j].s - at[last].s) / Math.max(1e-6, q.s - at[last].s)); last = i; } turn[i] = by; });
  at.forEach((q, i) => { q.u = turned(q.u, q.t, turn[i]); });
  if (closed) { const a = at[0], b = at.at(-1), by = Math.atan2(dot(cross(b.u, a.u), a.t), dot(b.u, a.u)); if (Math.abs(by) > 1e-4) for (const q of at) q.u = turned(q.u, q.t, by * q.s / line.long); }
  for (const q of at) q.l = norm(cross(q.u, q.t));
}
// Which way a line goes at b on its way from a to c, however near the one and far the other
function heading(a, b, c) { const y = sub(b, a), x = sub(c, b), m = len(x), n = len(y); return m < 1e-4 ? y : n < 1e-4 ? x : add(mul(x, n / m), mul(y, m / n)); }
function seated(line, seat) { // on the ground: seat() says where that is and which way it faces there. null: there is none
  let last = null; for (const q of line.at) { const g = seat(q.p, q.t, last); q.gone = !g; q.u = g?.u || last?.u || [0, 1, 0]; if (g) { q.p = g.p; last = { p: g.p, u: g.u }; } }
  const A = line.at, n = A.length; let g = 0; A.forEach((q, i) => { const o = A[i - 1]; if (o) g += q.gone || o.gone ? q.s - o.s : Math.min(len(sub(q.p, o.p)), 3 * (q.s - o.s)); q.g = g; }); line.ground = g; // metres on the ground itself
  A.forEach((q, i) => { if (q.gone) return; const ring = line.closed && (!i || i === n - 1), beside = (w) => { let j = i + w; while (A[j] && Math.abs(A[j].s - q.s) < 1e-6) j += w; return A[j] || q; }, a = ring ? A[n - 2] : beside(-1), b = ring ? A[1] : beside(1), d = heading(a.p, q.p, b.p); if (len(d) > 1e-6 && !a.gone && !b.gone) q.t = norm(d); }); // (where a ring closes, or the width changes at once, both that meet there lie alike)
  for (const q of A) { q.l = norm(cross(q.u, q.t)); q.t = norm(cross(q.l, q.u)); }
}
// Leaning into bends, and by hand. It turns about its lower edge, so that a road on the ground never sinks into it
function lean(line, info, auto, nodeS) {
  const { at, closed, long } = line, n = at.length; if (!auto && !info.some((q) => num(q.bank, 0) || q.spin)) return;
  const by = at.map((q, i) => { if (!auto) return 0; const a = at[Math.max(0, i - 1)], b = at[Math.min(n - 1, i + 1)], ds = b.s - a.s; return ds < 1e-4 ? 0 : dot(sub(b.t, a.t), q.l) / ds * (1 - ease(clamp((Math.abs(q.t[1]) - 0.15) / 0.35, 0, 1))); }); // (none in a loop)
  // evened out over a good way before and after, so that the lean comes and goes without a jerk
  const EVEN = 14, soft = at.map((q, i) => { if (!auto) return 0; let sum = 0, w = 0; for (const way of [-1, 1]) for (let j = way < 0 ? i : i + 1, gone = 0; gone < n; j += way, gone++) { let c = at[j], d = c && Math.abs(c.s - q.s); if (!c) { if (!closed) break; j = way < 0 ? n - 1 : 0; c = at[j]; } if (closed) { d = Math.abs(c.s - q.s); d = Math.min(d, long - d); } if (d >= EVEN) break; const x = 0.5 + 0.5 * Math.cos(Math.PI * d / EVEN), k = x * ((at[Math.min(n - 1, j + 1)].s - at[Math.max(0, j - 1)].s) / 2 || 1e-3); sum += by[j] * k; w += k; } return sum / (w || 1); });
  const own = (i) => num(info[((i % info.length) + info.length) % info.length].bank, 0);
  at.forEach((q, i) => {
    let k = 0; while (k < nodeS.length - 2 && nodeS[k + 1] < q.s) k++; const t = ease(clamp((q.s - nodeS[k]) / Math.max(1e-6, nodeS[k + 1] - nodeS[k]), 0, 1)), a = own(k), b = closed || k + 1 < info.length ? own(k + 1) : a;
    const fade = closed ? 1 : ease(clamp(Math.min(q.s, long - q.s) / 6, 0, 1)), r = (a + (b - a) * t) * DEG - Math.atan(18 * soft[i] / Math.hypot(1, 28 * soft[i])) * auto * fade; const sn = Math.abs(Math.sin(r)); let up = Math.hypot(sn, 0.1) - 0.1 + 0.1 * ease(Math.min(1, sn / 0.2)), roll = r; // (without a kink where the lean changes sides)
   
    if (info[k]?.spin && nodeS[k + 1] !== undefined) { const x = clamp((q.s - nodeS[k]) / Math.max(1e-6, nodeS[k + 1] - nodeS[k]), 0, 1); roll += Math.sign(info[k].spin) * ease(clamp((x - 0.1) / 0.8, 0, 1)) * Math.PI * 2; up = Math.max(up, ease(clamp(Math.min(x, 1 - x) / 0.3, 0, 1))); } // spin: once right round along this stretch, lifted first so that its edge clears the ground
    if (!roll && !up) return; q.p = add(q.p, mul(q.u, q.h * up)); q.u = turned(q.u, q.t, roll); q.l = norm(cross(q.u, q.t)); });
}

// ---- sharing the ground out
const CELL = 4, key = (x, z) => (x + 32768) * 65536 + z + 32768;
function gridOf(lines) {
  const g = new Map(); let far = 0; lines.forEach((L, a) => L.at.forEach((q, i) => { far = Math.max(far, q.h); const r = L.at[i + 1]; if (!r) return; const k = 0.1;
    for (let x = Math.floor((Math.min(q.p[0], r.p[0]) - k) / CELL); x <= Math.floor((Math.max(q.p[0], r.p[0]) + k) / CELL); x++) for (let z = Math.floor((Math.min(q.p[2], r.p[2]) - k) / CELL); z <= Math.floor((Math.max(q.p[2], r.p[2]) + k) / CELL); z++) { const c = key(x, z); let l = g.get(c); if (!l) g.set(c, l = []); l.push(a, i); } }));
  return { g, far: far + 0.1 };
}
function eachNear(grid, p, r, fn) { const seen = new Set(); for (let x = Math.floor((p[0] - r) / CELL); x <= Math.floor((p[0] + r) / CELL); x++) for (let z = Math.floor((p[2] - r) / CELL); z <= Math.floor((p[2] + r) / CELL); z++) { const l = grid.g.get(key(x, z)); if (l) for (let k = 0; k < l.length; k += 2) { const id = l[k] * 65536 + l[k + 1]; if (!seen.has(id)) { seen.add(id); fn(l[k], l[k + 1]); } } } }
// p beside the stretch from cross-section i to the next: how far along (t), aside (u) and above (up) it lies. null: before or past it
const F = { t: 0, u: 0, up: 0, h: 0, d: 0 };
function beside(A, i, p, slack = 1e-6) {
  const a = A[i], b = A[i + 1], dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], L = dx * dx + dy * dy + dz * dz; if (L < 1e-9) return null;
  // between the two cross-sections, which lie at an angle to each other in a bend
  const da = (p[0] - a.p[0]) * a.t[0] + (p[1] - a.p[1]) * a.t[1] + (p[2] - a.p[2]) * a.t[2], db = (p[0] - b.p[0]) * b.t[0] + (p[1] - b.p[1]) * b.t[1] + (p[2] - b.p[2]) * b.t[2];
  if (da < -slack || db > slack) return null; const t = da - db > 1e-9 ? clamp(da / (da - db), 0, 1) : 0, x = p[0] - a.p[0] - dx * t, y = p[1] - a.p[1] - dy * t, z = p[2] - a.p[2] - dz * t;
  const lx = a.l[0] + (b.l[0] - a.l[0]) * t, ly = a.l[1] + (b.l[1] - a.l[1]) * t, lz = a.l[2] + (b.l[2] - a.l[2]) * t, ux = a.u[0] + (b.u[0] - a.u[0]) * t, uy = a.u[1] + (b.u[1] - a.u[1]) * t, uz = a.u[2] + (b.u[2] - a.u[2]) * t;
  F.t = t; F.u = x * lx + y * ly + z * lz; F.up = x * ux + y * uy + z * uz; F.h = a.h + (b.h - a.h) * t; F.d = Math.hypot(F.u, F.up); return F;
}
const RANK = { rainbow: 2, tarmac: 1, path: 0 }; // where two looks meet, the one with the harder edge goes on and the other stops at it
const between = (a, b, t) => ({ s: a.s + (b.s - a.s) * t, p: mix(a.p, b.p, t), t: norm(mix(a.t, b.t, t)), u: norm(mix(a.u, b.u, t)), l: norm(mix(a.l, b.l, t)), h: a.h + (b.h - a.h) * t, lo: 0, hi: 0, dl: 0, dh: 0, turn: a.turn, up: a.up && b.up, g: a.g === undefined ? undefined : a.g + (b.g - a.g) * t });
// ---- who joins whom
// Roads become one where their surfaces truly run into each other: crossings, forks, a ramp that leaves gently. The foot of a loop or a
// corkscrew is not that: there the road only comes past itself on its way up. Such stretches stay whole, and step aside for each other, as
// much as they must and in a long easy line, just as a real loop comes down beside the way in.
//   q.up: this cross-section belongs to a stretch that goes on to stand on end
function standing(L) {
  const A = L.at, n = A.length; if (L.carpet) return false; let any = false; const on = A.map((q) => q.u[1] < 0.5); if (!on.includes(true)) return false;
  const j = (i) => (L.closed ? ((i % n) + n) % n : i), flat = (q) => q.u[1] > 0.9975;
  on.forEach((v, i) => { if (!v) return; A[i].up = any = true; for (const way of [-1, 1]) { let far = 0, k = i; for (let c = 0; c < n; c++) { const o = A[j(k)], q = A[j(k + way)]; if (!q || q.up && on[j(k + way)]) break; if (flat(q) || Math.abs(q.p[1] - A[i].p[1]) > 400) far += Math.min(9, Math.abs(q.s - o.s)); if (far > q.h * 2 + 6) break; q.up = true; k += way; } } });
  return any;
}
const ROOM = 4.2, GAP = 0.5; // metres: what must be free over a road that another stretch passes above, and between the edges of two that pass each other
const along = (a, b) => Math.abs(dot(a.t, b.t)) > 0.72; // side by side, rather than across
function stepAside(lines) {
  if (!lines.map(standing).includes(true)) return; const far = (L, s, t) => { const d = Math.abs(s - t); return L.closed ? Math.min(d, L.long - d) : d; };
  for (let round = 0; round < 5; round++) {
    const grid = gridOf(lines), push = []; let worst = 0;
    lines.forEach((L, a) => L.at.forEach((q, i) => { if (q.gone) return; let best = null, most = 0;
      eachNear(grid, q.p, q.h + grid.far, (b, k) => { const M = lines[b], c = M.at[k], e = M.at[k + 1]; if (c.gone || e.gone || !(q.up || c.up) || !along(q, c) || L.carpet && M.carpet || dot(q.u, c.u) < -0.2 || a === b && far(L, q.s, c.s) < 3 * Math.max(q.h, c.h) + 1) return;
        // where the other one lies as seen from here, square to the way both go
        const f = beside(M.at, k, q.p, 0.02); if (!f) return; const high = Math.abs(f.up), room = ROOM + Math.max(L.thick, M.thick); if (high > room) return; const want = q.h + f.h + GAP - Math.abs(f.u); if (want <= most) return; most = want; best = { u: f.u, l: c.l, b, k, way: Math.sign(dot(c.t, q.t)), s: c.s }; });
      if (best) push.push({ L, a, i, q, need: most, ...best }); }));
    if (!push.length) break;
    // one meeting: neighbours along the road that touch the same other stretch. It is settled as one, which of them goes to which side
    const meets = []; for (const p of push) { const m = meets.at(-1), o = m?.at(-1); if (o && o.L === p.L && o.b === p.b && Math.abs(p.q.s - o.q.s) < 6 && Math.abs(p.s - o.s) < 24) m.push(p); else meets.push([p]); }
    for (const m of meets) { let side = 0; for (const p of m) side += dot(p.l, p.q.l) * p.u; let d = Math.sign(side); if (Math.abs(side) / m.length < 0.05) d = m[0].b === m[0].a ? (m[0].q.s < m[0].s ? 1 : -1) * 1 : m[0].a < m[0].b ? 1 : -m[0].way; // right on top of each other: the one that comes first keeps left
      for (const p of m) { const M = lines[p.b]; if (p.L.carpet) continue; p.by = d * p.need / (M.carpet ? 1 : 2); worst = Math.max(worst, p.need); } }
    if (worst < 0.02) break;
    for (const L of lines) { const mine = push.filter((p) => p.L === L && p.by); if (!mine.length) continue; const A = L.at, shift = A.map((q) => { let hi = 0, lo = 0; for (const p of mine) { const R = Math.max(12, Math.abs(p.by) * 5, L.at[p.i].h * 3), d = far(L, q.s, p.q.s); if (d >= R) continue; const v = p.by * 1.02 * ease(1 - d / R); if (v > hi) hi = v; if (v < lo) lo = v; } return hi + lo; });
      A.forEach((q, i) => { if (shift[i]) q.p = add(q.p, mul(q.l, shift[i])); }); fair(L, (i) => shift[i] || shift[i - 1] || shift[i + 1]); }
  }
}
// after its middle has been moved: which way it goes now, and what is across it
function fair(L, moved) {
  const A = L.at, n = A.length, T = A.map((q, i) => { const go = (w) => { let j = i; for (let c = 0; c < n; c++) { j += w; if (L.closed) j = ((j % n) + n) % n; if (!A[j]) return q; if (len(sub(A[j].p, q.p)) > 1e-4) return A[j]; } return q; }, d = heading(go(-1).p, q.p, go(1).p); return moved(i) && dot(d, q.t) > 1e-6 ? norm(d) : q.t; });
  A.forEach((q, i) => { const x = cross(q.t, T[i]), s = len(x); if (s > 1e-7) q.u = norm(turned(q.u, mul(x, 1 / s), Math.atan2(s, dot(q.t, T[i])))); q.t = T[i]; q.l = norm(cross(q.u, q.t)); q.u = norm(cross(q.t, q.l)); });
}
export function layRoads(lines) {
  stepAside(lines); const grid = gridOf(lines), far1 = (L, s, t) => Math.abs(s - t); for (const L of lines) L.at0 = L.at; meet(lines, grid);
  const apart = (L, s, t) => { const d = Math.abs(s - t); return L.closed ? Math.min(d, L.long - d) : d; };
  const closeBy = (L, s, t, h, g) => { let d = Math.abs(s - t); if (L.closed) d = Math.min(d, L.long - d); return d < 3 * Math.max(h, g) + 1; }; // along one bend, rather than a road that comes back
  // Does a spot of cross-section q, u metres to its left, belong to another stretch? How much higher the road is there, or null
  const taken = (L, a, q, u) => {
    const p = add(q.p, mul(q.l, u)), mine = halfAt(L, q.s, q.h) - Math.abs(u); let best = null, most = -Infinity;
    eachNear(grid, p, grid.far, (b, i) => {
      const M = lines[b], c = M.at[i]; if (c.gone || M.at[i + 1].gone) return; const same = a === b, bend = same && closeBy(L, q.s, c.s, q.h, c.h); if (bend && apart(L, c.s, q.s) < 1e-6) return; if (!bend && (q.up || c.up) && along(q, c)) return;
      const f = beside(M.at, i, p); if (!f || Math.abs(f.u) > f.h || Math.abs(f.up) > (bend ? 1.6 : Math.max(0.6, Math.max(L.thick, M.thick) + 0.1)) + (L.carpet && M.carpet ? Math.min(3, 0.8 * (Math.abs(u) + Math.abs(f.u))) : 0)) return; // (carpets on a hillside: their middles lie at different heights)
      const s = c.s + (M.at[i + 1].s - c.s) * f.t; if (bend && apart(L, s, q.s) < 0.02 || dot(c.u, q.u) < 0.5) return; const half = halfAt(M, s, f.h); if (Math.abs(f.u) > half) return;
      const by = RANK[M.look] - RANK[L.look], theirs = half - Math.abs(f.u); if (by < 0 || !by && (theirs < mine - 1e-6 || Math.abs(theirs - mine) <= 1e-6 && (b < a || same && s < q.s))) return;
      if (theirs > most) { most = theirs; best = { up: f.up }; } });
    return best;
  };
  // Inside a bend tighter than the road is wide, cross-sections run past one another: what lies beyond where they meet is the bend turned inside out
  const turnsAt = (a, b) => { const d = sub(b.p, a.p), t = add(a.t, b.t), w = dot(sub(b.l, a.l), t), x = dot(d, t); if (Math.abs(w) < 1e-9 || x < 1e-9) return [Infinity, Infinity]; const u = -x / w; return u > 0 ? [Infinity, u] : [-u, Infinity]; };
  lines.forEach((L) => { const A = L.at, seg = A.map((q, i) => (A[i + 1] && A[i + 1].s - q.s > 1e-6 ? turnsAt(q, A[i + 1]) : null)); A.forEach((q, i) => { const l = seg[i - 1] || (L.closed && !i ? seg[A.length - 2] : null), n = seg[i] || (L.closed && i === A.length - 1 ? seg[0] : null), f = l || n || [Infinity, Infinity], g = n || f; q.turn = seg[i] || f; q.lim = [Math.max(f[0], g[0]), Math.max(f[1], g[1])]; }); });
  const share = (L, a, q) => { // what is left of a cross-section
    q.empty = false; const l = q.lim || q.turn, h = halfAt(L, q.s, q.h); q.tip = tipAt(L, q.s); q.lo = -Math.min(h, l[0]); q.hi = Math.min(h, l[1]); q.dl = q.dh = 0; q.cutLo = q.cutHi = false; if (q.gone) { q.empty = true; return q; } if (taken(L, a, q, 0)) { q.empty = true; q.lo = q.hi = 0; return q; }
    for (const k of [1, -1]) { const edge = k > 0 ? q.hi : -q.lo; let hit = taken(L, a, q, k * edge); if (!hit) continue; let x = 0, y = edge; for (let i = 0; i < 16; i++) { const m = (x + y) / 2, t = taken(L, a, q, k * m); if (t) { y = m; hit = t; } else x = m; }
      const d = -hit.up / 2; if (k > 0) { q.hi = x; q.dh = d; q.cutHi = true; } else { q.lo = -x; q.dl = d; q.cutLo = true; } } return q; };
  const state = (q) => (q.empty ? 'x' : (q.cutLo ? 'l' : '') + (q.cutHi ? 'h' : ''));
  // An end that runs into another road, or on into the next one, is no end: no line across it, no edge, and not rounded
  lines.forEach((L, a) => { L.open = [true, true]; if (L.closed) return; [L.at[0], L.at.at(-1)].forEach((q, k) => { const p = add(q.p, mul(q.t, k ? 0.5 : -0.5)); eachNear(grid, p, grid.far, (b, i) => { const M = lines[b]; if (b === a && far1(L, q.s, M.at0[i].s) < 3 * q.h + 1) return; const f = beside(M.at0, i, p, 0.05); if (f && Math.abs(f.u) < f.h + 0.05 && Math.abs(f.up) < Math.max(0.6, L.thick + 0.1) + (L.carpet ? 0.5 : 0) && dot(M.at0[i].u, q.u) > 0.5) L.open[k] = false; });
    const t = L.tips?.[k]; if (t) t.within = false; if (!t || L.open[k] || L.look !== 'path') return; const c = L.at.reduce((x, y) => (Math.abs(Math.abs(y.s - q.s) - t.deep) < Math.abs(Math.abs(x.s - q.s) - t.deep) ? y : x));
    eachNear(grid, c.p, grid.far, (b, i) => { if (b === a) return; const f = beside(lines[b].at0, i, c.p, 0.05); if (f && Math.abs(f.u) < f.h - 0.1 && Math.abs(f.up) < 1) t.within = true; }); }); });
  lines.forEach((L, a) => { for (const q of L.at) share(L, a, q); });
  const fresh = lines.map((L, a) => { const out = []; L.at.forEach((q, i) => { out.push(q); const r = L.at[i + 1]; if (!r || r.s - q.s < 1e-4 || q.gone || r.gone || state(q) === state(r)) return; // where that changes between two of them: right there
    let x = 0, y = 1, X = q, Y = r; for (let k = 0; k < 14 && (y - x) * (r.s - q.s) > 1e-3; k++) { const m = (x + y) / 2, n = share(L, a, between(q, r, m)); if (state(n) === state(q)) { x = m; X = n; } else { y = m; Y = n; } }
    if (X !== q) out.push(X); if (Y !== r) out.push(Y); }); return out; });
  // and where what is left of it does not run straight from one to the next, more of them
  const split = (L, a, q, r, deep, out) => { if (!deep || q.gone || r.gone || r.s - q.s < 0.004 && dot(q.t, r.t) > 0.9999 || !(q.cutLo || q.cutHi || q.empty) && !(r.cutLo || r.cutHi || r.empty) || q.empty && r.empty) return; const m = share(L, a, between(q, r, 0.5));
    const off = (k) => Math.abs(m[k] - (q[k] + r[k]) / 2); if (state(m) === state(q) && state(m) === state(r) && off('lo') < 0.035 && off('hi') < 0.035) return; split(L, a, q, m, deep - 1, out); out.push(m); split(L, a, m, r, deep - 1, out); };
  fresh.forEach((list, a) => { const out = []; list.forEach((q, i) => { out.push(q); if (list[i + 1]) split(lines[a], a, q, list[i + 1], 5, out); }); fresh[a] = out; });
  lines.forEach((L, a) => { L.at = fresh[a]; L.others = lines; }); return lines; return lines;
}
// Roads that cross at nearly one height are a junction: both are brought to the same height there, softly
function meet(lines, grid) {
  const pulls = [], TOL = 0.6;
  lines.forEach((L, a) => L.at.forEach((q, i) => { const r = L.at[i + 1]; if (!r || q.gone || r.gone) return; const mid = mix(q.p, r.p, 0.5);
    eachNear(grid, mid, 2, (b, j) => { if (b < a || b === a && j <= i + 1) return; const M = lines[b], c = M.at[j], e = M.at[j + 1]; if (c.gone || e.gone) return;
      const ax = r.p[0] - q.p[0], az = r.p[2] - q.p[2], bx = e.p[0] - c.p[0], bz = e.p[2] - c.p[2], D = ax * bz - az * bx; if (Math.abs(D) < 1e-9) return; const ox = c.p[0] - q.p[0], oz = c.p[2] - q.p[2], s = (ox * bz - oz * bx) / D, t = (ox * az - oz * ax) / D; if (s < 0 || s > 1 || t < 0 || t > 1) return;
      const y = q.p[1] + (r.p[1] - q.p[1]) * s, z = c.p[1] + (e.p[1] - c.p[1]) * t, d = z - y; if (Math.abs(d) < 1e-4 || Math.abs(d) > TOL || dot(q.u, c.u) < 0.5 || L.carpet || M.carpet) return; const reach = q.h + c.h + 4;
      pulls.push([L, q.s + (r.s - q.s) * s, d / 2, reach], [M, c.s + (e.s - c.s) * t, -d / 2, reach]); }); }));
  for (const [L, s, d, reach] of pulls) for (const q of L.at) { let x = Math.abs(q.s - s); if (L.closed) x = Math.min(x, L.long - x); if (x < reach) q.p = [q.p[0], q.p[1] + d * (0.5 + 0.5 * Math.cos(Math.PI * x / reach)), q.p[2]]; }
  // An end that runs onto another road lies on it
  lines.forEach((L, a) => { if (L.closed || L.carpet) return; for (const end of [L.at[0], L.at.at(-1)]) { let on = null; eachNear(grid, end.p, grid.far, (b, i) => { if (b === a || lines[b].carpet) return; const f = beside(lines[b].at, i, end.p); if (f && Math.abs(f.u) < f.h && Math.abs(f.up) < TOL && dot(lines[b].at[i].u, end.u) > 0.5) on = -f.up; });
    if (on) for (const q of L.at) { const x = Math.abs(q.s - end.s), reach = end.h * 2 + 4; if (x < reach) q.p = [q.p[0], q.p[1] + on * (0.5 + 0.5 * Math.cos(Math.PI * x / reach)), q.p[2]]; } } });
}

// ---- asking for places on it
export const lift = (q, u) => { const k = u > 0 ? q.hi && q.dh ? clamp(u / q.hi, 0, 1) : 0 : q.lo && q.dl ? clamp(u / q.lo, 0, 1) : 0; return k ? (u > 0 ? q.dh : q.dl) * ease(k) : 0; };
export const spot = (q, u) => { const y = lift(q, u); return [q.p[0] + q.l[0] * u + q.u[0] * y, q.p[1] + q.l[1] * u + q.u[1] * y, q.p[2] + q.l[2] * u + q.u[2] * y]; };
const find = (L, s) => { const A = L.at; let a = 0, b = A.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (A[m].s <= s) a = m; else b = m; } return a; };
export function pointOn(line, s, u, out = {}) {
  s = clamp(s, 0, line.long); const i = find(line, s), a = line.at[i], b = line.at[Math.min(line.at.length - 1, i + 1)], t = b.s - a.s > 1e-9 ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0;
  const pa = spot(a, u), pb = spot(b, u); out.p = mix(pa, pb, t); out.l = norm(mix(a.l, b.l, t)); out.t = norm(mix(a.t, b.t, t)); out.n = norm(mix(a.u, b.u, t)); out.h = a.h + (b.h - a.h) * t; out.i = i;
  const lo = a.lo + (b.lo - a.lo) * t, hi = a.hi + (b.hi - a.hi) * t; out.own = u >= lo - 1e-3 && u <= hi + 1e-3 && !a.empty && !b.empty;
  if (!out.own && line.others) { const o = covering(line, out.p, out.n, line); if (o) { out.p = o.p; out.n = o.n; out.over = true; return out; } } out.over = out.own;
  if (a.dl || a.dh || b.dl || b.dh) { const e = 0.1, x = mix(spot(a, u + e), spot(b, u + e), t), y = mix(spot(a, u - e), spot(b, u - e), t), ds = sub(pb, pa); if (len(ds) > 1e-6) { const n = norm(cross(ds, sub(x, y))); if (dot(n, out.n) > 0.3) out.n = n; } }
  return out;
}
// The stretch of any of these roads that owns the spot at p
export function covering(line, p, up, not = null) {
  line.grid ||= (line.others[0].grid ||= gridOf(line.others)); let best = null, bd = Infinity;
  eachNear(line.grid, p, 2, (b, i) => near(b, i)); if (!best) eachNear(line.grid, p, line.grid.far, (b, i) => near(b, i));
  function near(b, i) { const M = line.others[b], a = M.at[i], c = M.at[i + 1]; if (a.empty || c.empty || dot(a.u, up) < 0.4) return; const f = beside(M.at, i, p, 1e-3); if (!f || Math.abs(f.up) > Math.min(bd, M.carpet ? 1.7 + Math.abs(f.u) : 1.7)) return; const lo = a.lo + (c.lo - a.lo) * f.t, hi = a.hi + (c.hi - a.hi) * f.t; if (f.u < lo - 0.03 || f.u > hi + 0.03) return;
    bd = Math.abs(f.up); best = { line: M, s: a.s + (c.s - a.s) * f.t, u: f.u, up: f.up, h: f.h, p: mix(spot(a, f.u), spot(c, f.u), f.t), n: norm(mix(a.u, c.u, f.t)) }; }
  return best;
}

// ---- its edges: once round every stretch that is left
export function rimsOf(line) {
  const out = [], A = line.at, runs = []; let run = null;
  A.forEach((q, i) => { if (q.empty) { run = null; return; } if (!run) runs.push(run = []); run.push(q); });
  for (const r of runs) {
    if (r.length < 2) continue; const whole = line.closed && r.length === A.length, side = (k) => { const e = []; r.forEach((q, i) => { const u = k > 0 ? q.hi : q.lo, cut = k > 0 ? q.cutHi : q.cutLo, prev = r[i - 1], step = prev && Math.abs(prev.s - q.s) < 1e-9 && Math.abs(prev.h - q.h) > 1e-6; // the shoulder where it changes at once
      if (step && !cut && !(k > 0 ? prev.cutHi : prev.cutLo)) { const wider = q.h > prev.h, W = wider ? q : prev, o = mul(q.t, wider ? -1 : 1), at = [Math.min(q.h, prev.h), W.h]; for (const x of wider ? at : at.reverse()) e.push({ q: W, u: k * x, p: spot(W, k * x), out: o, up: q.u, free: true, s: q.s }); }
      e.push({ q, u, p: spot(q, u), out: outOf(q, u, k), up: q.u, free: !cut, s: q.s }); }); return e; };
    const L = side(1), R = side(-1).reverse(), cap = (q, k) => [q.hi, q.lo].map((u) => ({ q, u, p: spot(q, u), out: mul(q.t, k), up: q.u, free: true, s: q.s }));
    if (whole) { const c = joint(line); L.push(...c(1)); R.push(...c(-1)); out.push(Object.assign(L, { ring: true }), Object.assign(R, { ring: true })); continue; }
    const O = line.open || [true, true], first = r[0] === A[0] && !line.closed && O[0] || lost(A, r[0], -1), last = r.at(-1) === A.at(-1) && !line.closed && O[1] || lost(A, r.at(-1), 1), none = (q) => [q.hi, q.lo].map((u) => ({ q, u, p: spot(q, u), out: q.t, up: q.u, free: false, s: q.s }));
    out.push(Object.assign([...L, ...(last ? cap(r.at(-1), 1) : none(r.at(-1))), ...R, ...(first ? cap(r[0], -1).reverse() : none(r[0]).reverse())], { ring: true, capped: true }));
  }
  return out;
}
const outOf = (q, u, k) => { const t = q.tip; if (!t) return mul(q.l, k); const a = (Math.abs(u) / t.h) ** (TIP - 1) / t.h, b = ((t.deep - t.e) / t.deep) ** (TIP - 1) / t.deep; return norm(add(mul(q.l, k * a), mul(q.t, t.k ? b : -b))); };
const lost = (A, q, way) => !!A[A.indexOf(q) + way]?.gone; // the ground ends there, under a carpet
const joint = (line) => { const st = line.steps.find((s) => s.s === 0); return (k) => { if (!st) return []; const a = line.at[0], z = line.at.at(-1), wider = a.h > z.h, W = wider ? a : z, o = mul(a.t, wider ? -1 : 1); // a ring of road whose width jumps where it closes
  const e = [z.h, a.h].map((u) => ({ q: W, u: k * u, p: spot(W, k * u), out: o, up: a.u, free: true, s: 0 })); return k > 0 ? e : e.reverse(); }; };

// ---- the solid: what is drawn, in stretches that are one column of ground each
export function slabs(line, { most = 8 } = {}) {
  const out = [], A = line.at; let cur = null, turn = 0, s0 = 0; if (line.carpet) return out;
  const four = (q) => { const c = [q.lo, q.lo / 2, 0, q.hi / 2, q.hi]; return [c.map((u) => spot(q, u)), c.map((u) => sub(spot(q, u), mul(q.u, line.thick)))]; };
  const cap = (t, [a, b], k) => { for (let i = 0; i < 4; i++) { const q = [a[i], a[i + 1], b[i + 1], b[i]]; if (k) q.reverse(); t.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]); } };
  const close = (end) => { if (!cur) return; cap(cur, end, 0); out.push(cur); cur = null; }; let was = null;
  for (let i = 0; i + 1 < A.length; i++) {
    const a = A[i], b = A[i + 1]; if (a.empty || b.empty) { close(was); continue; } if (b.s - a.s < 1e-9) { close(was); continue; } const x = four(a), y = four(b); was = y;
    if (cur && (b.s - s0 > most || turn > 0.6)) close(x); if (!cur) { cur = []; cap(cur, x, 1); turn = 0; s0 = a.s; } turn += Math.acos(clamp(dot(a.u, b.u), -1, 1));
    for (const [f, g, k] of [[x[0], y[0], 0], [x[1], y[1], 1]]) for (let j = 0; j < 4; j++) { cur.push([f[j], g[j], g[j + 1]], [f[j], g[j + 1], f[j + 1]]); }
    for (const j of [0, 4]) cur.push([x[0][j], y[0][j], y[1][j]], [x[0][j], y[1][j], x[1][j]]);
  } close(was);
  return out.map((tris) => { const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); } return { tris, min, max }; });
}
// The heights of such a stretch at a place seen from above: [bottom, top], or null beside it
export function columnOf({ tris, min, max }) {
  const N = clamp(Math.ceil(Math.max(max[0] - min[0], max[2] - min[2]) / 1.2), 1, 32), wx = Math.max(1e-6, max[0] - min[0]) / N, wz = Math.max(1e-6, max[2] - min[2]) / N, cells = Array.from({ length: N * N }, () => []);
  for (const [a, b, c] of tris) { const D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(D) < 1e-9) continue; const T = [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], 1 / D];
    const f = (v, m, w) => clamp(Math.floor((v - m) / w), 0, N - 1), x0 = f(Math.min(a[0], b[0], c[0]), min[0], wx), x1 = f(Math.max(a[0], b[0], c[0]), min[0], wx), z0 = f(Math.min(a[2], b[2], c[2]), min[2], wz), z1 = f(Math.max(a[2], b[2], c[2]), min[2], wz);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) cells[x * N + z].push(T); }
  const out = [0, 0]; return (x, z) => { const i = Math.floor((x - min[0]) / wx), j = Math.floor((z - min[2]) / wz); if (x < min[0] - 1e-6 || z < min[2] - 1e-6 || x > max[0] + 1e-6 || z > max[2] + 1e-6) return null;
    let lo = Infinity, hi = -Infinity; for (const T of cells[clamp(i, 0, N - 1) * N + clamp(j, 0, N - 1)]) { const u = ((T[5] - T[8]) * (x - T[6]) + (T[6] - T[3]) * (z - T[8])) * T[9], v = ((T[8] - T[2]) * (x - T[6]) + (T[0] - T[6]) * (z - T[8])) * T[9], w = 1 - u - v; if (u < -1e-5 || v < -1e-5 || w < -1e-5) continue; const y = u * T[1] + v * T[4] + w * T[7]; if (y < lo) lo = y; if (y > hi) hi = y; }
    if (hi === -Infinity) return null; out[0] = lo; out[1] = hi; return out; };
}
export function boundsOf(line) { const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (const q of line.at) for (const u of [-q.h, 0, q.h]) for (const d of [0, line.carpet ? 0 : line.thick]) { const p = sub(add(q.p, mul(q.l, u)), mul(q.u, d)); for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); } } return { min, max }; }
