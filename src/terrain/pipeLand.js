// A Pipe among other land (terrain/joins.js), and a Loop, whose ends are cut flat and leave no groove to fill.
// Its rims are round, so beside a block, or end to end with another Pipe, there would be a
// groove between the two. Where a rim meets other land this fills the groove up, to look at (gfx/pipeFill.js) and to stand on alike:
// there the Pipe reaches the other piece with sharp edges, and its faces lie where they always did.
//
//   placePipe({ size, shape, pos, turn }) -> what gfx/landBuilder.js asks of a piece of land { x, z, base, far, inside, ... }, and
//     hull(x, y, z)    inside it if all its rims were sharp
//     meet(others)     works out the fills, stretches of rim [{ at, a, b, full, low, high, how, up }]. After that `inside` counts them in.
//                      at(m): the rim at m metres along it, { p, n, o } (the middle of its thickness, the way up, the way out), where the
//                      round edge begins. a, b: from where to where, full: the stretch in between that has sharp edges all along; on
//                      either side of that they ease back into the round ones. how: which edges meet the other land and are not rounded
//                      off at all (1 the upper, 2 the lower, 3 both). up: it looks up, as on a half-pipe, so it has grass
//     touches(other)   whether the two really touch, and not only their boxes
//   fillSolids(piece, scale, flags) -> collider descriptions for the fills, in the piece's own units
import { Vector3 as V } from 'three';
import { bentShape, pipeSet, squared, SHARP } from '../play/bends.js';
import { shapeGap } from '../play/planetShapes.js';
import { sweptStrip } from '../collision/sweptSection.js';

const STEP = 0.25, NEAR = 0.05;
export function placePipe({ size, shape: { kind, props }, pos: [px, py, pz], turn = 0 }) {
  const loop = kind === 'loop', round = bentShape(kind, size, false, +props.thickness || 0, loop ? undefined : pipeSet(props)), sharp = loop ? round : squared(round), S = sharp.strip, T = round.thick / 2, long = S.to, wide = S.half, by = sharp.by || 0;
  const c = Math.cos(turn), s = Math.sin(turn), at = new V(), here = (x, y, z) => at.set((x - px) * c - (z - pz) * s, y - py, (x - px) * s + (z - pz) * c), there = (p) => [px + p.x * c + p.z * s, py + p.y, pz - p.x * s + p.z * c];
  const off = (x, y, z, by2) => y < py - 0.02 || Math.abs(y - py - size[1] / 2) > size[1] / 2 + by2 || Math.hypot(x - px, z - pz) > far + by2, far = Math.hypot(size[0], size[2]) / 2 + 0.02;
  const hull = (x, y, z) => !off(x, y, z, 0.02) && shapeGap(sharp, here(x, y, z)) < 0.01;
  const piece = { pipe: true, loop, round, sharp, size, x: px, z: pz, y: py, turn, base: py, far, hull, fills: [], there, plain: (x, y, z) => !off(x, y, z, 0.02) && shapeGap(round, here(x, y, z)) < 0.01 };
  // which fills reach a point that is inside the hull. (Its nearest place on the strip: how far along, how far across)
  const place = (p) => { let best = Infinity, l = 0; for (const g of S.segs) { const n = Math.max(1, Math.ceil(g.len / 0.5)); for (let i = 0; i <= n; i++) { const m = g.s0 + g.len * i / n, q = S.at(m).p, d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (d < best) { best = d; l = m; } } }
    const q = S.at(l); return [l + (p.x - q.p.x) * q.t.x + (p.y - q.p.y) * q.t.y, p.z]; };
  piece.inside = (x, y, z) => { if (piece.plain(x, y, z)) return true; if (!piece.fills.length || !hull(x, y, z)) return false; const [l, w] = place(here(x, y, z).clone()), k = SHARP + 0.02;
    return piece.fills.some((f) => { const m = f.end ? w : l, out = f.end ? (f.k < 0 ? by - l : l - long + by) : w * f.k - wide + by; return m > f.full[0] - k && m < f.full[1] + k && out > -k; }); };
  piece.meet = (others) => {
    piece.fills = []; const list = others.filter((o) => Math.hypot(o.x - px, o.z - pz) < o.far + far + 0.2); if (!list.length || by < 0.02) return piece;
    const solid = (p) => { const q = there(p); return list.some((o) => (o.hull || o.inside)(...q)); }, p = new V(), r = round.r, free = !S.closed && !S.flat;
    // at a place of the rim, 0: free, 3: land all along it, 1 and 2: beside its upper or its lower face alone. That is: is there land right beyond it, or, for one that looks up, land as high as it is on either side?
    const beyond = (e, o) => [-0.8, 0, 0.8].filter((k) => solid(p.copy(e.p).addScaledVector(o, SHARP + NEAR).addScaledVector(e.n, k * T))).length > 1;
    // A groove is only there where that land comes up level with one of the two faces, and that face shows. A rim that goes down into lower ground stays round
    const level = (e, o) => [1, -1].some((k) => solid(p.copy(e.p).addScaledVector(o, SHARP + NEAR).addScaledVector(e.n, k * (T - 0.04))) && !solid(p.copy(e.p).addScaledVector(o, SHARP - 0.08).addScaledVector(e.n, k * (T + NEAR))));
    const meets = (e, o) => (beyond(e, o) && level(e, o) ? 3 : o.y > 0.5 ? [1, -1].reduce((m, k, i) => m + (solid(p.copy(e.p).addScaledVector(o, SHARP - 0.08).addScaledVector(e.n, k * (T + NEAR))) ? i + 1 : 0), 0) : 0);
    // stretches of a rim from `from` to `to`: test(m) at every step, and their ends found by halving
    const stretches = (from, to, test) => { const n = Math.max(2, Math.ceil((to - from) / STEP)), out = []; let was = test(from), since = from; const edge = (a, b, on) => { for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (test(m) === on) a = m; else b = m; } return (a + b) / 2; };
      for (let i = 1; i <= n; i++) { const m = from + (to - from) * i / n, now = test(m); if (now !== was) { const x = edge(from + (to - from) * (i - 1) / n, m, was); if (was) out.push([since, x, was]); since = x; } was = now; } if (was) out.push([since, to, was]); return out.filter(([a, b]) => b - a > 0.1); };
    // sharp: how the rim lies at its furthest. ends: whether either end of the whole rim goes on into more of the same (or is cut flat), and needs no easing. lim: where its own round corners begin
    const fill = (test, at, from, to, ends, lim, more) => { for (const [x, y, how] of stretches(from, to, test)) {
      // An arch that only dips through a lawn is level with it for a moment, and simply goes in there. A filler would stand up out of the grass as a spike
      if (y - x < r && x > from + 0.02 && y < to - 0.02) continue;
      const f = { at, how, ...more }, one = (m, end, k, on) => (Math.abs(m - end) < 0.02 ? (on ? [end, end] : [lim[k], k ? Math.max(lim[1] - r, (x + y) / 2) : Math.min(lim[0] + r, (x + y) / 2)]) : [k ? Math.max(m, Math.min(lim[1], m + r)) : Math.min(m, Math.max(lim[0], m - r)), m]);
      const A = one(x, from, 0, ends[0]), B = one(y, to, 1, ends[1]); f.a = A[0]; f.b = B[0]; f.full = [A[1], B[1]]; piece.fills.push(f); } };
    for (const k of [-1, 1]) { const o = (e) => e.o.multiplyScalar(k), on = (m, t) => { if (S.closed) { const e = S.at(m ? 0.01 : long - 0.01, k * wide); return meets(e, o(e)) > 0; } /* (it goes round: on from its end to its start) */ const e = S.at(m, k * wide); return !free || beyond(e, e.t.multiplyScalar(t)); };
      fill((m) => { const e = S.at(m, k * wide); return meets(e, o(e)); }, (m) => { const e = S.at(S.closed ? (m + long) % long : m, k * (wide - by)); return { p: e.p, n: e.n, o: o(e) }; }, 0, long, [on(0, -1), on(long, 1)], free ? [by, long - by] : S.closed ? [-r, long + r] : [0, long], { k, up: false }); }
    if (free) for (const k of [-1, 1]) { const m = k < 0 ? 0 : long, up = S.at(m).t.y * k > 0.5, on = (t) => { const e = S.at(m, t * wide); return beyond(e, e.o.multiplyScalar(t)); };
      fill((z) => { const e = S.at(m, z); return meets(e, e.t.multiplyScalar(k)); }, (z) => { const e = S.at(k < 0 ? by : long - by, z); return { p: e.p, n: e.n, o: e.t.multiplyScalar(k) }; }, -wide, wide, [on(-1), on(1)], [by - wide, wide - by], { k, end: true, up }); }
    return piece;
  };
  piece.touches = (o) => { // anywhere along its faces and rims
    if (Math.hypot(o.x - px, o.z - pz) > o.far + far + 0.1) return false; const solid = o.hull || o.inside, n = Math.min(80, Math.ceil(long / 0.6)), m = Math.min(40, Math.max(2, Math.ceil(wide * 2 / 0.6))), p = new V();
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const z = (j / m * 2 - 1) * (wide + SHARP), e = S.at(long * i / n, z), over = i === 0 && !S.closed ? -1 : i === n && !S.closed ? 1 : 0;
      for (const k of [-1, 0, 1]) if (solid(...there(p.copy(e.p).addScaledVector(e.n, k * (T + 0.015)).addScaledVector(e.t, over * (SHARP + 0.015)).addScaledVector(e.o, j === 0 ? -0.015 : j === m ? 0.015 : 0)))) return true; }
    return false; };
  return piece;
}

// The places along a fill, close enough together to look and feel round, each with how far its edges have eased back to round: 0 sharp .. 1 round
export function alongFill({ sharp }, f) {
  const S = sharp.strip, marks = new Set([f.a, f.b, ...f.full]), out = []; if (!f.end) for (const g of S.segs) { if (g.s0 > f.a && g.s0 < f.b) marks.add(g.s0); if (g.R) for (let i = 1, n = Math.ceil(g.len / g.R / 0.12); i < n; i++) { const m = g.s0 + g.len * i / n; if (m > f.a && m < f.b) marks.add(m); } }
  for (const [x, y] of [[f.a, f.full[0]], [f.full[1], f.b]]) for (let i = 1; i < 6; i++) marks.add(x + (y - x) * i / 6);
  for (const m of [...marks].sort((a, b) => a - b)) if (!out.length || m - out.at(-1).m > 1e-4) { const t = m < f.full[0] ? (f.full[0] - m) / (f.full[0] - f.a) : m > f.full[1] ? (m - f.full[1]) / (f.b - f.full[1]) : 0; out.push({ m, ease: t * t * (3 - 2 * t) }); }
  return out;
}
// What the rim looks like cut through, from the upper face to the lower: [{ up, out, n, o }], metres along n and o of f.at and the way it faces.
// least: how round a sharp edge is that meets nothing
export function rimCut({ round: { r, thick } }, f, ease, least = SHARP) {
  const out = []; for (const k of [1, -1]) { const e = f.how & (k > 0 ? 1 : 2) ? 0 : least, R = e + (r - e) * ease; for (let i = 0; i <= 4; i++) { const a = (k > 0 ? i : 4 - i) / 4 * Math.PI / 2, n = k * Math.cos(a), o = Math.sin(a); out.push({ up: k * (thick / 2 - R) + R * n, out: r - R + R * o, n, o }); } } return out;
}
export function fillSolids(piece, scale = [1, 1, 1], flags = {}) {
  const out = [], T = piece.round.thick / 2, into = Math.min(0.3, piece.round.strip.half / 2);
  for (const f of piece.fills) { const rings = alongFill(piece, f).map(({ m, ease }) => { const { p, n, o } = f.at(m); return [{ up: T, out: -into }, ...rimCut(piece, f, ease), { up: -T, out: -into }].map((q) => p.clone().addScaledVector(n, q.up).addScaledVector(o, q.out).toArray().map((v, i) => v / scale[i])); }); sweptStrip(out, rings, flags); }
  return out;
}
