// Relief for walls and rims: a style says how far the surface lies back at each place, and the finished surface's points move there.
//   relief({ depth, reach, along, up, soft }) -> { lines, carve, ... }: spread into a style's cover, sides, v1 or v2 (hooks: index.js)
// depth(t, h, side, P) -> metres (0 or more) behind the outline. t = metres along the wall, h = height, side = which way the wall faces, 0 or 1. Round a corner the
//   two are blended, so t may run on for ever: the relief lies at fixed places in the piece's own metres, and resizing a block uncovers more of it.
//   It may return [depth, shade]: shade under 1 paints that place darker.
// slide(t, h, side) -> [e, a, b]: at this height the slanting edge between two flat facets lies at e, in the cell from a to b. Points along the wall move so that some lie right on it
// along, up: [spacing] or a function (lo, hi) -> coordinates of the grid lines it needs that way; up left out = one line every 0.5 m
// mean: the usual depth. A block's corners lie back by just that much, so they stay whole and neither stick out nor crumble
// carve(net, prims, much): much under 1 = shallower, for a block that is bent round afterwards
// reach: how far in from the edge a flat top gives way with it (more than the deepest depth)
const every = (s) => (lo, hi) => { const o = []; for (let i = Math.ceil(lo / s); i * s <= hi; i++) o.push(i * s); return o; }, asLines = (v) => (typeof v === 'function' ? v : every(v));
// a corner that starts or ends at some height (a window's, say) comes in gradually over these steps
const LEVELS = [0, -0.25, 0.25, -0.5, 0.5];
// The surface has its points halfway between grid lines. crease(x): a point exactly at x, where the slope changes. gap(x): one just before and one just after, where the depth jumps
export const crease = (x) => [x - 0.02, x + 0.02], gap = (x) => [x - 0.04, x, x + 0.04];
export function relief({ depth, mean = 0.2, reach = 0.5, along = 0.4, up = 0.5, slide = null, ...rest }) {
  const across = asLines(along), high = asLines(up);
  return {
    ...rest,
    lines: (axis, lo, hi) => (axis === 1 ? high : across)(lo, hi),
    carve(net, prims, much = 1) {
      const { pos, nor, prim } = net, n = prim.length, e = 0.01, move = new Float32Array(n * 3); net.shade = new Float32Array(n).fill(1);
      const inside = (i, p, q, h) => prims.some((P, k) => k !== i && P.a === prims[i].a && h > P.lo[P.a] && h < P.hi[P.a] && P.edge(p, q) < -0.03);
      // a small block has shallow relief, or little would be left of it
      const small = prims.map((P) => { const [u, w] = [(P.a + 1) % 3, (P.a + 2) % 3], s = Math.min(P.hi[u] - P.lo[u], P.hi[w] - P.lo[w]); return { k: Math.min(1, Math.max(0.12, (s - 0.6) / 3)), far: Math.min(reach, s * 0.42) }; });
      // and the corners of a block stay whole. A corner where the wall runs on into the next block is none
      const real = new Map(), corner = (i, c, h) => { const key = i * 4 + c + '|' + Math.round(h * 4); let o = real.get(key); if (o === undefined) { const P = prims[i], a = P.a, e = Math.min(0.3, (P.hi[a] - P.lo[a]) / 2); h = Math.max(P.lo[a] + e, Math.min(P.hi[a] - e, Math.round(h * 4) / 4)); const u = (P.a + 1) % 3, w = (P.a + 2) % 3, su = c & 1 ? 1 : -1, sw = c & 2 ? 1 : -1, p = su > 0 ? P.hi[u] : P.lo[u], q = sw > 0 ? P.hi[w] : P.lo[w]; real.set(key, o = !inside(i, p + su * 0.08, q - sw * 0.12, h) && !inside(i, p - su * 0.12, q + sw * 0.08, h) && [p, q]); } return o; };
      const whole = (i, p, q, h) => { let m = 1; for (let c = 0; c < 4; c++) { const o = corner(i, c, h); if (!o) continue; const d = Math.max(Math.abs(p - o[0]), Math.abs(q - o[1])); if (d < 0.75) { const f = Math.max(0, (d - 0.2) / 0.55); m = Math.min(m, f * f * (3 - 2 * f)); } } return m; };
      // cover: only a rim that hangs free is shaped. One that turns into more cover, or runs into a wall, stays put
      const held = prims.map((P) => (P.s ? P.s.cells.flatMap((c) => c.e.flatMap((kind, m) => (kind === 'in' || kind === 'free' || kind === 'low' ? [] : [m < 2 ? [c[m ? 'p1' : 'p0'], c[m ? 'p1' : 'p0'], c.q0, c.q1] : [c.p0, c.p1, c[m > 2 ? 'q1' : 'q0'], c[m > 2 ? 'q1' : 'q0']]]))) : []));
      const loose = (i, p, q) => { let m = 1; for (const [a, b, c, d] of held[i]) m = Math.min(m, Math.max(0, Math.hypot(Math.max(a - p, p - b, 0), Math.max(c - q, q - d, 0)) - 0.3) / 0.5); return m; };
      // the same for one side of a box, s = the way it moves. Behind the side, its relief ends sooner towards a corner, where the next side's begins: they never pull at the same place.
      // Just above and below another block, that block's corners count too, or its foot would stand open where the relief under it lies deeper
      const near = prims.map((P, i) => prims.flatMap((Q, k) => (k === i || (!Q.s && !P.s && Q.a === P.a && [0, 1, 2].every((x) => Q.lo[x] < P.hi[x] + 0.6 && Q.hi[x] > P.lo[x] - 0.6)) ? [k] : [])));
      const freed = (i, s, c, h, far) => { let m = 1; for (const b of near[i]) { const { a, lo, hi } = prims[b], up = Math.max(lo[a] - h, h - hi[a], 0); if (up > 0.6) continue; const level = Math.min(hi[a] - 0.05, Math.max(lo[a] + 0.05, h));
        for (const dh of LEVELS) for (let k = 0; k < 4; k++) { const o = corner(b, k, level + dh); if (!o) continue; const back = Math.abs(c[s] - o[s]); if (back > far) continue; const f = Math.min(1, Math.max(0, (Math.abs(c[1 - s] - o[1 - s]) - back - 0.2) / 0.55)), e = f * f * (3 - 2 * f); m = Math.min(m, e + (1 - e) * Math.min(1, Math.max(0, up + Math.abs(dh) - 0.1) * 2)); } } return m; };
      // Walls stand on boxes. Each side of the box moves in on its own, and what lies behind it gives way less and less, so nothing can fold over, however tight the corner
      // slide: in each cell of a wall one column of points goes onto the slanting edge and the others spread out evenly either side of it. Not where another block begins or ends
      const cols = new Map(), cells = new Map(), wall = (i, s, sg) => i * 4 + s * 2 + (sg > 0 ? 1 : 0);
      if (slide) for (let v = 0; v < n; v++) { const i = prim[v], P = prims[i]; if (P.s) continue; for (const s of [0, 1]) { const x = (P.a + 1 + s) % 3, sg = Math.sign(nor[v * 3 + x]); if (Math.abs(nor[v * 3 + x]) < 0.99) continue; const k = wall(i, s, sg); if (!cols.has(k)) cols.set(k, new Set()); cols.get(k).add(Math.round(pos[v * 3 + (P.a + 2 - s) % 3] * 1000)); } }
      const pivot = (i, s, sg, h, a, b) => { const key = [wall(i, s, sg), Math.round(a * 50), Math.round(h * 2)].join(); let c = cells.get(key); if (c !== undefined) return c; const P = prims[i], x = (P.a + 1 + s) % 3, y = (P.a + 2 - s) % 3, edge = sg > 0 ? P.hi[x] : P.lo[x];
        const busy = prims.some((Q) => [Q.lo[y], Q.hi[y]].some((e) => e > a - 0.75 && e < b + 0.75) && Q.lo[x] < edge + 0.15 && Q.hi[x] > edge - 0.15 && h > Q.lo[P.a] - 0.8 && h < Q.hi[P.a] + 0.8); c = 0;
        if (!busy) for (const q of cols.get(wall(i, s, sg)) || []) if (q / 1000 > a + 0.05 && q / 1000 < b - 0.05 && (!c || Math.abs(q / 1000 - (a + b) / 2) < Math.abs(c - (a + b) / 2))) c = q / 1000; cells.set(key, c); return c; };
      const slid = (i, s, sg, h, t) => { const [e, a, b] = slide(t, h, s), c = pivot(i, s, sg, h, a, b); return !c ? t : t < c ? a + (t - a) / (c - a) * (e - a) : b - (b - t) / (b - c) * (b - e); };
      // (in1: the height just inside the block, or, at the foot of a wall, just above the ground it stands on)
      for (let v = 0; v < n; v++) {
        const i = prim[v], P = prims[i]; if (P.s) continue; const a = P.a, ax = [(a + 1) % 3, (a + 2) % 3], c = ax.map((x) => pos[v * 3 + x]), h = pos[v * 3 + a], tilt = nor[v * 3 + a], own = tilt > 0 ? h > P.hi[a] - 0.35 : h < P.lo[a] + 0.35, in1 = Math.abs(tilt) > 0.3 ? h + Math.sign(tilt) * (own ? -0.12 : 0.06) : h, { k: thin, far } = small[i]; let tone = 1, face = 0;
        for (const s of [0, 1]) { const x = ax[s], t = c[1 - s]; for (const sg of [-1, 1]) { const edge = sg > 0 ? P.hi[x] : P.lo[x], dist = (edge - c[s]) * sg; if (dist >= far) continue;
          const out = edge + sg * 0.06; if (s ? inside(i, t, out, in1) : inside(i, out, t, in1)) continue; // another block carries on here
          const free = freed(i, s, c, in1, far);
          const k = Math.min(1, 1 - (dist - 0.03) / far), go = slide ? slid(i, s, sg, h, t) : t, o = depth(go, h, s, P), [d, dark] = typeof o === 'number' ? [o, 1] : o; move[v * 3 + ax[1 - s]] += (go - t) * k; move[v * 3 + x] -= sg * (mean + (d - mean) * free * much) * thin * k;
          const f = Math.max(0, nor[v * 3 + x] * sg); if (f > face) { face = f; tone = 1 + (dark - 1) * f * (0.3 + 0.7 * free * thin); } } }
        net.shade[v] = tone;
      }
      // the cover has an outline of any shape: there every point moves straight in from its edge
      for (let v = 0; v < n; v++) {
        const i = prim[v], P = prims[i]; if (!P.s) continue; const a = P.a, u = (a + 1) % 3, w = (a + 2) % 3, p = pos[v * 3 + u], q = pos[v * 3 + w], h = pos[v * 3 + a], d = P.edge(p, q), k = Math.min(1, 1 + (d + 0.04) / small[i].far) * loose(i, p, q); if (k <= 0) continue;
        let x = nor[v * 3 + u], y = nor[v * 3 + w], l = Math.hypot(x, y);
        if (l < 0.2) { x = P.edge(p + e, q) - P.edge(p - e, q); y = P.edge(p, q + e) - P.edge(p, q - e); l = Math.hypot(x, y); if (l < 1e-6 || inside(i, p + x / l * (0.06 - d), q + y / l * (0.06 - d), h - Math.sign(nor[v * 3 + a]) * 0.12)) continue; } // on a flat: the way to the nearest edge, if that edge is open
        x /= l; y /= l; const at = (t, side) => { const o = depth(t, a === 1 ? h : pos[v * 3 + 1], side, P); return typeof o === 'number' ? [o, 1] : o; }, A = x * x > 1e-3 ? at(q, 1) : [0, 1], B = y * y > 1e-3 ? at(p, 0) : [0, 1], free = whole(i, p, q, h - Math.sign(nor[v * 3 + a]) * 0.12), m = (mean + (x * x * A[0] + y * y * B[0] - mean) * free) * k * small[i].k;
        move[v * 3 + u] = -x * m; move[v * 3 + w] = -y * m; net.shade[v] = 1 + (x * x * A[1] + y * y * B[1] - 1) * k * (0.3 + 0.7 * free * small[i].k);
      }
      for (let i = 0; i < n * 3; i++) pos[i] += move[i];
      relight(net);
    },
  };
}
// New normals from the moved surface: for the light on worn stone, and for its shadows on cut stone. Flat tops and undersides keep theirs
function relight({ pos, nor, quads }) {
  const N = new Float64Array(nor.length); for (const { 1: sg, v: V } of quads) { const [a, b, c, d] = V.map((i) => i * 3), s = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]), t = [0, 1, 2].map((k) => pos[d + k] - pos[b + k]), x = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const l = Math.hypot(...x) || 1; for (const i of V) for (let k = 0; k < 3; k++) N[i * 3 + k] += x[k] * sg / Math.sqrt(l); } // between even weight and weight by size, so a long face doesn't drown a narrow edge
  for (let i = 0; i < nor.length; i += 3) { const near = Math.max(Math.abs(nor[i]), Math.abs(nor[i + 1]), Math.abs(nor[i + 2])) > 0.9999 && Math.abs(nor[i + 1]) > 0.9999; if (near) continue; const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l > 1e-9) for (let k = 0; k < 3; k++) nor[i + k] = N[i + k] / l; }
}
// Smooth noise along a line and over a plane, the same every time
const hash = (i, j) => { let t = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const ease = (f) => f * f * (3 - 2 * f), mix = (a, b, t) => a + (b - a) * t;
export const spot = hash;
export const wander = (x, seed = 0) => { const i = Math.floor(x); return mix(hash(i, seed), hash(i + 1, seed), ease(x - i)); };
export const drift = (x, y, seed = 0) => { const j = Math.floor(y); return mix(wander(x, seed + j * 131), wander(x, seed + (j + 1) * 131), ease(y - j)); };
