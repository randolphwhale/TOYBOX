// Relief for walls and rims: a style says how far the surface lies back at each place, and the finished surface's points move there.
//   relief({ depth, reach, along, up, soft }) -> { lines, carve, ... }: spread into a style's cover, sides, v1 or v2 (hooks: index.js)
// depth(t, h, side, P) -> metres (0 or more) behind the outline. t = metres along the wall, h = height, side = 0 for walls that face along z, 1 for x. Round a corner the
//   two are blended, so t may run on for ever: the relief lies at fixed places in the piece's own metres, and resizing a block uncovers more of it.
//   It may return [depth, shade]: shade under 1 paints that place darker.
// along, up: [spacing] or a function (lo, hi) -> coordinates of the grid lines it needs that way; up left out = one line every 0.5 m
// reach: how far in from the edge a flat top gives way with it (more than the deepest depth)
// soft: true for worn, rounded relief (its light is worked out again). Left out = for flat-shaded rock.
const every = (s) => (lo, hi) => { const o = []; for (let i = Math.ceil(lo / s); i * s <= hi; i++) o.push(i * s); return o; }, asLines = (v) => (typeof v === 'function' ? v : every(v));
export function relief({ depth, reach = 0.5, along = 0.4, up = 0.5, soft = false, ...rest }) {
  const across = asLines(along), high = asLines(up);
  return {
    ...rest,
    lines: (axis, lo, hi) => (axis === 1 ? high : across)(lo, hi),
    carve(net, prims) {
      const { pos, nor, prim } = net, n = prim.length, e = 0.01, move = new Float32Array(n * 3); net.shade = new Float32Array(n).fill(1);
      const inside = (i, p, q, h) => prims.some((P, k) => k !== i && P.a === prims[i].a && h > P.lo[P.a] - 0.02 && h < P.hi[P.a] + 0.02 && P.edge(p, q) < -0.03);
      for (let v = 0; v < n; v++) {
        const i = prim[v], P = prims[i], a = P.a, u = (a + 1) % 3, w = (a + 2) % 3, p = pos[v * 3 + u], q = pos[v * 3 + w], h = pos[v * 3 + a], d = P.edge(p, q), k = Math.min(1, 1 + (d + 0.04) / reach); if (k <= 0) continue;
        let x = nor[v * 3 + u], y = nor[v * 3 + w], l = Math.hypot(x, y);
        if (l < 0.2) { x = P.edge(p + e, q) - P.edge(p - e, q); y = P.edge(p, q + e) - P.edge(p, q - e); l = Math.hypot(x, y); if (l < 1e-6 || inside(i, p + x / l * 0.12, q + y / l * 0.12, h)) continue; } // on a flat: the way to the nearest edge, if that edge is open
        x /= l; y /= l; const at = (t, side) => { const o = depth(t, a === 1 ? h : pos[v * 3 + 1], side, P); return typeof o === 'number' ? [o, 1] : o; }, A = x * x > 1e-3 ? at(q, 1) : [0, 1], B = y * y > 1e-3 ? at(p, 0) : [0, 1], m = (x * x * A[0] + y * y * B[0]) * k;
        move[v * 3 + u] = -x * m; move[v * 3 + w] = -y * m; net.shade[v] = 1 + (x * x * A[1] + y * y * B[1] - 1) * k;
      }
      for (let i = 0; i < n * 3; i++) pos[i] += move[i];
      if (soft) relight(net, move);
    },
  };
}
// New normals from the moved surface, only where something moved; flat tops and undersides keep theirs
function relight({ pos, nor, quads }, move) {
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
