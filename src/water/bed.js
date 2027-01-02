// What lies under and around a body of water, as one small picture the water's shader reads. Nothing here knows what shape the land or the
// water has: it only asks, column by column, where solid things are. So any land shape, joined land and water of any outline work the same way.
//
//   bedMap({ x0, z0, w, d, top, bottom, inside(x, z), solids: Collider[], pools: Collider[] }) -> { data: Float32Array rgba, nx, nz, ... }
//     x0, z0, w, d: the rectangle in world metres; top: height of the surface; bottom(x, z) or number: the water's own underside.
//     R  metres to the nearest land that breaks the surface (negative inside that land)
//     G  metres of water below the surface, down to the ground or to the water's own underside
//     B  metres to the nearest open edge, where the water simply ends in the air
//     A  1 where the water lies on ground, 0 where its own underside hangs free, -1 where that hangs free and something solid lies right on the surface
//   solidsAround(world | list, box) -> the colliders that count: solid, standing still, and not a creature, ride or pickup.
export const FAR = 8; // distances are not needed beyond this
const ACTORS = new Set(['enemies', 'characters', 'vehicles', 'items', 'powerups', 'mounts']);
const _l = [0, 0], _q = [0, 0];

export const countsAsBed = (c) => {
  const f = c.flags || {}, o = c.owner; if (!c.enabled || c.solid === false || f.weave || f.climb) return false;
  if (!o) return true; if (o.isActor || o.isPlayer || o.isWater || o.inactive || ACTORS.has(o.def?.category)) return false;
  return !o.part?.props?.$motion && !o.moves;
};
export function solidsAround(all, { x0, z0, w, d, top, low }) {
  const out = [], m = 0.5; // land that only touches the edge counts too
  for (const c of all) if (c.maxX > x0 - m && c.minX < x0 + w + m && c.maxZ > z0 - m && c.minZ < z0 + d + m && c.minY < top + 0.01 && c.maxY > low && countsAsBed(c)) out.push(c);
  return out;
}

// solid between which heights at a world point? null = not there
function span(c, x, z) {
  const l = c.toLocal(x, z, _l); if (c.closestLocal(l[0], l[1], _q) > 1e-6) return null;
  const t = c.topLocal(l[0], l[1]), b = c.bottomLocal(l[0], l[1]); return t > b + 1e-6 ? [b, t] : null;
}

export function bedMap({ x0, z0, w, d, top, bottom, inside, solids = [], pools = [], under = [], texels = 160, finest = 0.1 }) {
  const cell = Math.max(finest, Math.max(w, d) / texels), pad = 2, nx = Math.ceil(w / cell) + pad * 2, nz = Math.ceil(d / cell) + pad * 2;
  const ox = x0 + w / 2 - nx * cell / 2, oz = z0 + d / 2 - nz * cell / 2, X = (i) => ox + (i + 0.5) * cell, Z = (j) => oz + (j + 0.5) * cell;
  const low = typeof bottom === 'function' ? bottom : () => bottom, EPS = 0.015;
  // 0 water, 1 land, 2 open air. Other water with its surface at the same height is not an edge
  const landAt = (x, z) => { for (const c of solids) { const s = span(c, x, z); if (s && s[1] > top - EPS && s[0] < top - EPS) return true; } return false; }; // (what only lies on the surface does not break it)
  const wetAt = (x, z) => inside(x, z) || pools.some((c) => { const s = span(c, x, z); return s && Math.abs(s[1] - top) < 0.03; });
  const lost = (x, z) => under.some((c) => { const s = span(c, x, z); return s && s[1] > top + 0.03 && s[0] < top; }); // inside another body that reaches past this surface
  const stateAt = (x, z) => (landAt(x, z) ? 1 : wetAt(x, z) && !lost(x, z) ? 0 : 2);
  const N = nx * nz, state = new Uint8Array(N), ground = new Float32Array(N).fill(-1e9), roof = new Uint8Array(N);
  for (const c of solids) { // each solid only visits the columns under it
    const i0 = Math.max(0, Math.floor((c.minX - ox) / cell - 0.5)), i1 = Math.min(nx - 1, Math.ceil((c.maxX - ox) / cell - 0.5)), j0 = Math.max(0, Math.floor((c.minZ - oz) / cell - 0.5)), j1 = Math.min(nz - 1, Math.ceil((c.maxZ - oz) / cell - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i; if (state[k] === 1) continue; const s = span(c, X(i), Z(j)); if (!s) continue; if (s[1] > top - EPS) { if (s[0] < top - EPS) state[k] = 1; else if (s[1] > top + 0.05) roof[k] = 1; } else if (s[1] > ground[k]) ground[k] = s[1]; }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (state[k] !== 1 && (!wetAt(X(i), Z(j)) || lost(X(i), Z(j)))) state[k] = 2; }
  // the exact place between two columns where one kind ends, then the nearest such place for every column
  const shores = [0, 0]; // steps from water to land, and to open air
  const near = [new Float32Array(N * 2).fill(1e9), new Float32Array(N * 2).fill(1e9)]; // to land, to the open edge
  const cross = (a, b, ax, az, bx, bz) => { let lo = 0, hi = 1; for (let n = 0; n < 6; n++) { const m = (lo + hi) / 2; if (stateAt(ax + (bx - ax) * m, az + (bz - az) * m) === a) lo = m; else hi = m; } const m = (lo + hi) / 2; return [ax + (bx - ax) * m, az + (bz - az) * m]; };
  const offer = (F, k, x, z, px, pz) => { if ((px - x) ** 2 + (pz - z) ** 2 < (F[k * 2] - x) ** 2 + (F[k * 2 + 1] - z) ** 2) { F[k * 2] = px; F[k * 2 + 1] = pz; } };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (const [di, dj] of [[1, 0], [0, 1]]) {
    if (i + di >= nx || j + dj >= nz) continue; const a = j * nx + i, b = (j + dj) * nx + i + di, A = state[a], B = state[b]; if (A === B || (A && B)) continue; shores[(A || B) - 1]++;
    const F = near[A === 1 || B === 1 ? 0 : 1], ax = X(i), az = Z(j), bx = X(i + di), bz = Z(j + dj), p = cross(A, B, ax, az, bx, bz); offer(F, a, ax, az, ...p); offer(F, b, bx, bz, ...p);
  }
  for (const F of near) for (const back of [0, 1, 0]) for (let m = 0; m < N; m++) { const k = back ? N - 1 - m : m, i = k % nx, j = (k / nx) | 0, x = X(i), z = Z(j);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if ((di || dj) && a >= 0 && b >= 0 && a < nx && b < nz) { const q = (b * nx + a) * 2; if (F[q] < 1e8) offer(F, k, x, z, F[q], F[q + 1]); } } }
  const data = new Float32Array(N * 4), far = (F, k) => (F[k * 2] > 1e8 ? FAR : Math.min(FAR, Math.hypot(F[k * 2] - X(k % nx), F[k * 2 + 1] - Z((k / nx) | 0))));
  let lying = 0, wet = 0;
  for (let k = 0; k < N; k++) { const own = low(X(k % nx), Z((k / nx) | 0)), g = Math.max(own, ground[k]), on = ground[k] > own - 0.06 ? 1 : 0;
    data[k * 4] = far(near[0], k) * (state[k] === 1 ? -1 : 1); data[k * 4 + 1] = state[k] === 1 ? 0 : top - g; data[k * 4 + 2] = far(near[1], k) * (state[k] === 2 ? -1 : 1); data[k * 4 + 3] = state[k] === 1 || on ? 1 : roof[k] ? -1 : 0; if (!state[k]) { wet++; lying += on; } }
  // the walls round a body that reaches past this surface belong to it up to half their thickness: else a strip of this surface shows along them, in mid-water
  if (under.length) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (state[k] !== 1) continue; let gone = 9, sea = 9;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const q = b * nx + a, D = Math.hypot(di, dj); if (state[q] === 0) sea = Math.min(sea, D); else if (state[q] === 2 && D < gone && lost(X(a), Z(b))) gone = D; }
    if (gone < sea) data[k * 4 + 2] = -cell; }
  // land has no depth of its own: it takes that of the water nearest to it, so that the colour runs on unbroken where the shader looks in at an angle
  let edge = []; const has = new Uint8Array(N); for (let k = 0; k < N; k++) if (state[k] !== 1) { has[k] = 1; edge.push(k); }
  while (edge.length) { const next = []; for (const k of edge) { const i = k % nx, j = (k / nx) | 0; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const q = b * nx + a; if (has[q]) continue; has[q] = 1; data[q * 4 + 1] = data[k * 4 + 1]; next.push(q); } } edge = next; }
  return { data, nx, nz, cell, ox, oz, w: nx * cell, d: nz * cell, lying: wet ? lying / wet : 0, open: shores[1] / Math.max(1, shores[0] + shores[1]), state };
}
