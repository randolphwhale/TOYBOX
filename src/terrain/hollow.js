// A Pipe that goes through other land hollows it out: what lies inside the Pipe is taken away, to look at and to walk through alike, so
// that a Pipe pushed through a Hill is a way through it.
//
//   hollowOf(pipe, land) -> null, or { prisms, faces, ... } : what the Pipe takes from that piece. Both are placed (terrain/landShapes.js, pipeLand.js)
//     prisms   the room that is taken: [{ poly: [[x, y], ...], z0, z1 }], each outline bulging, in the Pipe's own frame, in metres. Along the
//              Pipe it is cut in the middle of the Pipe's own wall, so the Pipe hides the cut, and at its rims level with its inside
//              (bare earth lies as much deeper there as the Pipe's own does, so the two are level)
//     faces    where the cut can be seen, because no wall of the Pipe is there: [{ a, b, z0, z1 }] stand along the Pipe, [{ poly, z, k }] close its end
//     reach(x, z) -> [low, high] | null   what is taken of the column there
//   cutNet(net, hollows)              takes the room out of a net of triangles { p, n, t, c, i }
//   hollowSolids(desc, land, scale)   the solid shape of that piece, as height fields one over the other
//
// Land that only lies in the Pipe like a floor stays: it has to rise above the middle of the opening somewhere. A Pipe that is open at the
// top opens the land above it to the sky. It takes nothing beyond its own ends: land that goes
// on there closes it. Only where the land ends about where the Pipe does (MOUTH) is that last bit of it taken too, or a thin plate would be left.
// A closed Pipe has a floor of its own: ground that would just show through that (SHALLOW) goes, and so does
// ground just under it, which may be drawn a little higher than it is where it is rounded into other land (SWELL, as gfx/landMeld.js).
import { turfOf } from '../play/bends.js';
const MOUTH = 0.3, SHALLOW = 0.4, SWELL = 0.22, DIP = 0.06, OVER = 0.05, SEEN = 0.24, FLOOR = 0.3, SKY = 400;

const bounds = (poly) => [0, 1].flatMap((a) => [Math.min(...poly.map((p) => p[a])), Math.max(...poly.map((p) => p[a]))]);
// The outline of the opening, off: metres in from the middle of the wall
function sectionOf(S, off) {
  const pts = []; for (const g of S.segs) { const n = g.R ? Math.max(3, Math.ceil(g.len / g.R / 0.13)) : 1; for (let i = pts.length ? 1 : 0; i <= n; i++) { const m = g.s0 + g.len * i / n; if (m > S.to + 1e-6) break; const { p, n: up } = S.at(m); pts.push({ x: p.x, y: p.y, nx: up.x, ny: up.y }); } }
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length, side = Math.sign(pts.reduce((a, p) => a + (cx - p.x) * p.nx + (cy - p.y) * p.ny, 0)) || 1;
  let poly = pts.map((p) => [p.x + p.nx * side * off, p.y + p.ny * side * off]); if (S.closed && Math.hypot(poly[0][0] - poly.at(-1)[0], poly[0][1] - poly.at(-1)[1]) < 1e-4) poly.pop();
  if (area(poly) < 0) poly.reverse(); return poly; // (counter-clockwise: its open side, if it has one, runs from the last corner to the first)
}
const area = (poly) => poly.reduce((a, p, i) => { const q = poly[(i + 1) % poly.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
const within = (poly, x, y) => poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= -1e-9; });
const boxPoly = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function hollowOf(pipe, land) {
  if (Math.hypot(pipe.x - land.x, pipe.z - land.z) > pipe.far + land.far) return null;
  const S = pipe.sharp.strip, wide = S.half, to = pipe.round.set?.to || 'down', open = !S.closed, mid = sectionOf(S, 0), inner = sectionOf(S, pipe.round.thick / 2 - (pipe.round.grass === 1 ? turfOf(pipe.round, {}) + 0.012 : 0.02)), rim = Math.min(pipe.round.r, wide * 0.4); if (mid.length < 3) return null;
  const c = Math.cos(pipe.turn), s = Math.sin(pipe.turn), here = (x, z) => [(x - pipe.x) * c - (z - pipe.z) * s, (x - pipe.x) * s + (z - pipe.z) * c], there = (x, y, z) => [pipe.x + x * c + z * s, pipe.y + y, pipe.z - x * s + z * c];
  const [x0, x1, y0, y1] = bounds(inner), foot = land.base - pipe.y, spots = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const x = x0 + (x1 - x0) * i / 8, y = y0 + (y1 - y0) * j / 8; if (within(inner, x, y)) spots.push([x, y]); }
  const middle = (y0 + y1) / 2, along = Math.max(4, Math.ceil(wide)); let deep = false, flush = false;
  for (let i = 0; i <= along && !deep; i++) deep = spots.some(([x, y]) => y > middle && land.inside(...there(x, y, (i / along * 2 - 1) * (wide - 0.05))));
  if (!deep && !open) { let up = -Infinity; for (let i = 0; i <= along * 2; i++) for (let j = 1; j < 8; j++) { const p = there(x0 + (x1 - x0) * j / 8, 0, (i / along - 1) * (wide - 0.05)); if (land.plan(p[0], p[2]) < 0 && land.low(p[0], p[2]) < pipe.y + y0 + 0.02) up = Math.max(up, land.top(p[0], p[2]) - pipe.y - y0); } deep = up > -SWELL && up < SHALLOW; flush = deep && up < DIP; } if (!deep) return null;
  // up through the land above it, or down to the ground the land lies on, if its open side is nearly there
  const lips = (poly) => [poly.at(-1), poly[0]], shaft = (poly) => { if (!open) return null; const [a, b] = lips(poly), l = Math.min(a[0], b[0]), r = Math.max(a[0], b[0]), y = (a[1] + b[1]) / 2; return to === 'up' ? boxPoly(l, r, y, SKY) : to === 'down' && y < foot + FLOOR ? boxPoly(l, r, Math.min(y, foot) - 0.2, y) : null; };
  // (land that is level with its lips has nothing to take above them, and keeps its grass up to the opening)
  const over = (y) => [0, 0.5, 1].some((i) => [0.2, 0.5, 0.8].some((j) => { const [a, b] = lips(mid), p = there(a[0] + (b[0] - a[0]) * i, y, (j * 2 - 1) * wide); return land.inside(...p); })), edge = open && to === 'up' && !over(Math.max(mid[0][1], mid.at(-1)[1]) + 0.08) ? inner : mid;
  const prisms = [], faces = [], sides = (poly, z0, z1, from = 0, n = poly.length) => { for (let i = from; i < from + n; i++) faces.push({ a: poly[i], b: poly[(i + 1) % poly.length], z0, z1 }); };
  const room = (poly, z0, z1, bare) => { const all = [poly]; prisms.push({ poly, z0, z1 }); const more = shaft(edge); if (more) { if (bare && edge === mid) { const [p, q] = lips(poly), [r, t] = lips(mid), w = [p, q, t, r]; /* between the two pairs of lips */ if (Math.abs(p[1] - r[1]) > 0.01) { if (area(w) < 0) w.reverse(); prisms.push({ poly: w, z0, z1 }); all.push(w); } } if (bare && edge === mid) for (const [p, q] of [[lips(poly)[0], lips(mid)[0]], [lips(poly)[1], lips(mid)[1]]]) { const on = (p[1] - q[1]) * Math.sign((x0 + x1) / 2 - p[0]) + (q[0] - p[0]) * (to === 'up' ? 1 : -1) > 0; /* it faces the opening */ faces.push({ a: on ? p : q, b: on ? q : p, z0, z1 }); }  prisms.push({ poly: more, z0, z1 }); all.push(more); const o = to === 'up' ? [-0.08, 0] : [0, 0.08], at = (i, d) => [more[i][0], more[i][1] + d]; /* (a little on into the Pipe's own lip, so that no gap shows there) */ faces.push({ a: at(1, o[0]), b: at(2, o[1]), z0, z1 }, { a: at(3, o[1]), b: at(0, o[0]), z0, z1 }); } if (bare) sides(poly, z0, z1, 0, poly.length - 1); if (!more && (open || bare)) sides(poly, z0, z1, poly.length - 1, 1); return all; };
  room(mid, rim - wide, wide - rim, false);
  const clear = (z) => { const top = to === 'up' && open ? [...spots, ...spots.map(([x]) => [x, y1 + 0.5])] : spots; return !top.some(([x, y]) => land.inside(...there(x, y, z))); };
  // (what closes it goes on a little behind its sides: two edges that only just meet let the sky through)
  const wider = (poly) => { const [a, b, c, d] = bounds(poly), x = (a + b) / 2, y = (c + d) / 2, u = 1 + 2 * OVER / (b - a), v = 1 + 2 * OVER / (d - c); return poly.map((p) => [x + (p[0] - x) * u, y + (p[1] - y) * v]); };
  // its rims are round, so there and beyond them the land itself goes on as far in as the Pipe does
  // Ground about level with its floor begins in one line, where the round of the rim has dipped DIP under it: any nearer the two would show through each other in rags
  if (flush) { const poly = sectionOf(S, pipe.round.thick / 2 - 0.02 - DIP), d = Math.min(rim, 0.02 + DIP), z = wide - rim + Math.sqrt(rim * rim - (rim - d) ** 2); prisms.push({ poly, z0: -z, z1: rim - wide }, { poly, z0: wide - rim, z1: z }); }
  else for (const k of [-1, 1]) { const on = clear(k * (wide + MOUTH)), z = wide + (on ? MOUTH : 0), all = room(inner, k < 0 ? -z : wide - rim, k < 0 ? rim - wide : z, true); if (!on) for (const poly of all) faces.push({ poly: wider(poly), z: k * wide, k }); }
  for (const p of prisms) p.box = [...bounds(p.poly), p.z0, p.z1];
  const reach = (x, z) => { const [u, w] = here(x, z); let lo = Infinity, hi = -Infinity; for (const p of prisms) { const [a, b] = p.box; if (w < p.z0 || w > p.z1 || u <= a || u >= b) continue;
    p.poly.forEach((q, i) => { const r = p.poly[(i + 1) % p.poly.length]; if ((q[0] - u) * (r[0] - u) > 0 || q[0] === r[0]) return; const y = q[1] + (r[1] - q[1]) * (u - q[0]) / (r[0] - q[0]); lo = Math.min(lo, y); hi = Math.max(hi, y); }); } return hi > lo ? [pipe.y + lo, pipe.y + hi] : null; };
  return { prisms, faces, here, there, reach, y: pipe.y };
}

// ---- to look at
// Everything of the net that lies in the room goes. Triangles across its edge are cut along it
export function cutNet(net, hollows) {
  const { p: P, n: N, t: T, c: C } = net, old = P.length / 3, mix = (a, b, k) => { for (const [list, w] of [[P, 3], [N, 3], [T, 2], [C, 3]]) for (let q = 0; q < w; q++) list.push(list[a * w + q] + (list[b * w + q] - list[a * w + q]) * k); return P.length / 3 - 1; };
  for (const h of hollows) for (const pr of h.prisms) {
    const spot = new Map(), at = (v) => { let q = spot.get(v); if (!q) { const [x, z] = h.here(P[v * 3], P[v * 3 + 2]); spot.set(v, q = [x, P[v * 3 + 1] - h.y, z]); } return q; }, [ax, bx, ay, by, az, bz] = pr.box, keep = [], out = (list) => { for (let k = 2; k < list.length; k++) keep.push(list[0], list[k - 1], list[k]); };
    const planes = pr.poly.map((a, i) => { const b = pr.poly[(i + 1) % pr.poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; return ([x, y]) => (x - a[0]) * nx + (y - a[1]) * ny; }).concat(([, , z]) => pr.z0 - z, ([, , z]) => z - pr.z1);
    for (let i = 0; i < net.i.length; i += 3) { const tri = [net.i[i], net.i[i + 1], net.i[i + 2]], q = tri.map(at);
      if ([[0, ax, bx], [1, ay, by], [2, az, bz]].some(([k, lo, hi]) => q.every((v) => v[k] <= lo) || q.every((v) => v[k] >= hi)) || planes.some((f) => q.every((v) => f(v) >= -1e-7))) { keep.push(...tri); continue; }
      let rest = tri; const parts = []; for (const f of planes) { const d = rest.map((v) => f(at(v))); if (d.every((v) => v <= 1e-7)) continue; const ins = [], outs = [];
        rest.forEach((v, k) => { const w = rest[(k + 1) % rest.length], e = d[k], g = d[(k + 1) % rest.length]; if (e <= 1e-7) ins.push(v); if (e >= -1e-7) outs.push(v); if (e < -1e-7 && g > 1e-7 || e > 1e-7 && g < -1e-7) { const m = mix(v, w, e / (e - g)); ins.push(m); outs.push(m); } });
        if (outs.length > 2) parts.push(outs); rest = ins; if (rest.length < 3) break; }
      if (rest.length < 3) keep.push(...tri); else parts.forEach(out); }
    net.i = keep; }
  return P.length / 3 > old ? sewn(net, old, mix) : net;
}
// Every corner that the cutting made (from number `from` on) and that lies on the edge of a triangle beside it becomes a corner of that one too:
// where one side of an edge has a corner and the other has none, single dots of what is behind show through
function sewn(net, from, mix) {
  const P = net.p, NEAR = 2e-4, spots = [], seen = new Map(), used = new Set(net.i);
  for (let v = from; v < P.length / 3; v++) { if (!used.has(v)) continue; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], k = `${Math.round(x / NEAR)},${Math.round(y / NEAR)},${Math.round(z / NEAR)}`, o = seen.get(k); if (o !== undefined) { for (let q = 0; q < 3; q++) P[v * 3 + q] = P[o * 3 + q]; continue; } seen.set(k, v); spots.push([x, y, z]); }
  spots.sort((a, b) => a[0] - b[0]); const first = (x) => { let l = 0, r = spots.length; while (l < r) { const m = (l + r) >> 1; if (spots[m][0] < x) l = m + 1; else r = m; } return l; };
  const on = (a, b) => { const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], dx = P[b * 3] - ax, dy = P[b * 3 + 1] - ay, dz = P[b * 3 + 2] - az, L = dx * dx + dy * dy + dz * dz; if (L < 1e-6) return null; const l = Math.sqrt(L), hi = Math.max(ax, ax + dx) + NEAR; let best = null, mid = 1;
    for (let i = first(Math.min(ax, ax + dx) - NEAR); i < spots.length && spots[i][0] <= hi; i++) { const s = spots[i], x = s[0] - ax, y = s[1] - ay, z = s[2] - az, t = (x * dx + y * dy + z * dz) / L; if (t * l < 2 * NEAR || (1 - t) * l < 2 * NEAR || Math.abs(t - 0.5) >= mid) continue; if (Math.hypot(x - dx * t, y - dy * t, z - dz * t) < NEAR) { mid = Math.abs(t - 0.5); best = [s, t]; } } return best; };
  const out = [], todo = []; for (let i = 0; i < net.i.length; i += 3) todo.push([net.i[i], net.i[i + 1], net.i[i + 2], 0]);
  while (todo.length) { const [a, b, c, done] = todo.pop(); let hit = null, q = 0; const v = [a, b, c]; for (; q < 3 && !hit; q++) if (!(done >> q & 1)) hit = on(v[q], v[(q + 1) % 3]); if (!hit) { out.push(a, b, c); continue; }
    q--; const e = v[q], f = v[(q + 1) % 3], g = v[(q + 2) % 3], m = mix(e, f, hit[1]); for (let k = 0; k < 3; k++) P[m * 3 + k] = hit[0][k]; todo.push([e, m, g, 2], [m, f, g, 4]); } // (the new edge between the two halves is theirs alone)
  net.i = out; return net;
}
// The cut itself, where it shows: put({ x, y, z }, normal, along, up) adds a corner to the net and gives its number. skin: how the walls of the
// land really lie, { out(y, top): how far out of its outline they are at a height, at: [the heights where that changes] }
export function cutFaces(net, hollow, land, put, skin = { out: () => 0, at: [] }) {
  const f = (p) => { const top = land.top(p[0], p[2]); const low = land.low(p[0], p[2]); return Math.max(low - p[1], p[1] - top, land.plan(p[0], p[2]) - skin.out(p[1] - low + land.base, top - low + land.base)); }, low = land.base - hollow.y - 0.05, high = land.base - hollow.y + 0.05 + (land.high ??= Math.max(land.top(land.x, land.z), ...land.outline.map((o) => land.top(o.x, o.z)), ...Array.from({ length: 81 }, (_, i) => land.top(land.x + (i % 9 - 4) / 4 * land.far, land.z + (Math.floor(i / 9) - 4) / 4 * land.far))) - land.base);
  const rows = (a, b, tall) => { const n = Math.max(1, Math.ceil(tall / SEEN)), out = Array.from({ length: n + 1 }, (_, i) => i / n); if (Math.abs(b - a) > 1e-4) for (const y of skin.at) for (const e of [-0.004, 0.004]) { const v = (y - hollow.y + e - a) / (b - a); if (v > 0 && v < 1) out.push(v); } return out.sort((p, q) => p - q).filter((v, i, l) => !i || v - l[i - 1] > 1e-5); };
  const grid = (at, wide, V, tall, n) => { const I = Math.max(1, Math.ceil(wide / SEEN)), J = V.length - 1, pts = new Map(), get = (i, j) => { const k = i * (J + 1) + j; let v = pts.get(k); if (!v) { const [x, y, z] = at(i / I, V[j]), w = hollow.there(x, y, z); pts.set(k, v = { w, d: f(w), a: i / I * wide, b: V[j] * tall }); } return v; };
    const c = hollow.there(0, 0, 0), e = hollow.there(...n), N = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], corner = (v) => (v.id ??= put({ x: v.w[0], y: v.w[1], z: v.w[2] }, N, v.a, v.b)), edges = new Map();
    const edge = (p, q) => { const u = p.d <= 0 ? p : q, v = u === p ? q : p; let m = edges.get(u)?.get(v); if (m) return m; let lo = 0, hi = 1; const mix = (k) => [0, 1, 2].map((i) => u.w[i] + (v.w[i] - u.w[i]) * k); for (let i = 0; i < 10; i++) { const k = (lo + hi) / 2; if (f(mix(k)) <= 0) lo = k; else hi = k; } m = { w: mix(lo), d: 0, a: u.a + (v.a - u.a) * lo, b: u.b + (v.b - u.b) * lo }; if (!edges.has(u)) edges.set(u, new Map()); edges.get(u).set(v, m); return m; };
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const q = [get(i, j), get(i + 1, j), get(i + 1, j + 1), get(i, j + 1)], list = []; if (q.every((v) => v.d > 0)) continue; q.forEach((v, k) => { const w = q[(k + 1) % 4]; if (v.d <= 0) list.push(v); if ((v.d <= 0) !== (w.d <= 0)) list.push(edge(v, w)); }); for (let k = 2; k < list.length; k++) net.tri(corner(list[0]), corner(list[k - 1]), corner(list[k])); } };
  for (const face of hollow.faces) {
    if (face.poly) { const [x0, x1, a, b] = bounds(face.poly), y0 = Math.max(a, low), y1 = Math.min(b, high); if (y1 <= y0) continue; // a slice at a time, each as wide as the opening is there
      const span = (v) => { const y = Math.max(a + 1e-5, Math.min(b - 1e-5, v)); /* (right on its top or bottom, rounding could miss it) */ let l = Infinity, r = -Infinity; face.poly.forEach((q, i) => { const w = face.poly[(i + 1) % face.poly.length]; if ((q[1] - y) * (w[1] - y) > 0) return; for (const x of q[1] === w[1] ? [q[0], w[0]] : [q[0] + (w[0] - q[0]) * (y - q[1]) / (w[1] - q[1])]) { l = Math.min(l, x); r = Math.max(r, x); } }); return l < r ? [l, r] : [(x0 + x1) / 2, (x0 + x1) / 2]; };
      grid((u, v) => { const y = y0 + (y1 - y0) * v, [l, r] = span(y); return [l + (r - l) * u, y, face.z]; }, x1 - x0, rows(y0, y1, y1 - y0), y1 - y0, [0, 0, -face.k]); continue; }
    let [a, b] = [face.a, face.b]; const flat = Math.abs(b[1] - a[1]) < 1e-6, cut = (p, q) => { const y = Math.max(low, Math.min(high, p[1])); return flat || y === p[1] ? p : [p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]), y]; }; if (Math.max(a[1], b[1]) < low || Math.min(a[1], b[1]) > high) continue; [a, b] = [cut(a, b), cut(b, a)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue; grid((u, v) => [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, face.z0 + (face.z1 - face.z0) * u], face.z1 - face.z0, rows(a[1], b[1], l), l, [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0]);
  }
}

// ---- to stand on
// What is left of a column is a few stretches one over the other, so the piece becomes as many height fields. desc: the solid shape it has when
// whole, scale: of the piece that it belongs to
// Land whose solid shape is no height field gets one from its own outline and top: box = { size, at } as terrain/landShapes.js, boxOf, tells of it
export function fieldOf(land, { size, at }, scale) {
  const [w, h, d] = size, c = Math.cos(land.turn), s = Math.sin(land.turn), spot = (u, v) => { const x = u * w / 2, z = v * d / 2; return [land.x + x * c + z * s, land.z - x * s + z * c]; };
  let lu = NaN, lv = NaN, q; const col = (u, v) => { if (u !== lu || v !== lv) { const [x, z] = spot(u, v); q = land.plan(x, z) < 0 ? [(land.low(x, z) - land.base) / h, (land.top(x, z) - land.base) / h] : null; lu = u; lv = v; } return q; };
  return { shape: 'surface', offset: [at[0] / scale[0], 0, at[1] / scale[2]], half: [w / 2 / scale[0], d / 2 / scale[2]], h: h / scale[1], flags: { solid: true }, top: (u, v) => col(u, v)?.[1] ?? -1e6, bottom: (u, v) => col(u, v)?.[0] ?? 1e6 };
}
export function hollowSolids(desc, land, scale, mid = [0, 0]) { // mid: where the land's own middle lies from where the piece stands
  const { offset: [ox, oy, oz], half: [hx, hz], h } = desc, c = Math.cos(land.turn), s = Math.sin(land.turn), tall = h * scale[1], from = land.base + oy * scale[1], keep = 0.02;
  const left = (u, v) => { const x = (ox + u * hx) * scale[0] - mid[0], z = (oz + v * hz) * scale[2] - mid[1], X = land.x + x * c + z * s, Z = land.z - x * s + z * c, t = desc.top ? desc.top(u, v) : 1, b = desc.bottom ? desc.bottom(u, v) : 0; if (!(t > b)) return [];
    let list = [[from + b * tall, from + Math.min(1, t) * tall]]; for (const hol of land.hollows) { const r = hol.reach(X, Z); if (r) list = list.flatMap(([l, k]) => (r[1] <= l || r[0] >= k ? [[l, k]] : [[l, r[0]], [r[1], k]])).filter(([l, k]) => k - l > keep); } return list; };
  let lu = NaN, lv = NaN, was; const at = (u, v) => { if (u !== lu || v !== lv) { was = left(u, v); lu = u; lv = v; } return was; };
  return Array.from({ length: land.hollows.length + 1 }, (_, i) => ({ ...desc, shape: 'surface', top: (u, v) => { const q = at(u, v)[i]; return q ? (q[1] - from) / tall : -1e6; }, bottom: (u, v) => { const q = at(u, v)[i]; return q ? (q[0] - from) / tall : 1e6; } }));
}
