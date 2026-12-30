// Takes corners out of a net of triangles where they change nothing that can be seen: where the surface, the way it is lit, its colour and its
// painting run on as straight lines without them anyway. Its edges stay as they are, so it still fits whatever lies against it.
//   thinNet(net)      net: { p, n, t, c, i } as in gfx/landBuilder.js
const FAR = 0.003, LIT = 0.015, TINT = 0.006, PAINT = 0.0015; // the most that a place may shift: metres, direction, shade, texture tiles
export function thinNet(net) {
  const I = net.i, T = I.length / 3; if (T < 60) return net; const { p: P, n: N, t: U, c: C } = net, V = P.length / 3;
  const tris = Int32Array.from(I), dead = new Uint8Array(T), round = Array.from({ length: V }, () => null), fixed = new Uint8Array(V), lost = Array.from({ length: T }, () => null); // lost: the corners that each triangle has taken the place of, which are held against every change that follows
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const v = tris[t * 3 + k]; (round[v] ||= []).push(t); }
  const next = new Map(), ringOf = (v) => { // the corners round v in their order, or null: it lies on an edge
    next.clear(); const list = round[v]; if (!list || list.length < 3) return null; for (const t of list) { const a = t * 3, k = tris[a] === v ? 0 : tris[a + 1] === v ? 1 : 2, from = tris[a + (k + 1) % 3]; if (next.has(from)) return null; next.set(from, tris[a + (k + 2) % 3]); }
    const first = next.keys().next().value, ring = [first]; for (let q = next.get(first); q !== first; q = next.get(q)) { if (q === undefined || ring.length > list.length) return null; ring.push(q); } return ring.length === list.length ? ring : null; };
  const near = new Uint32Array(V); let mark = 0;
  // whether a place on the old surface (between corners a and b, k of the way) is where the new triangles have it, and looks the same there
  let nx = 0, ny = 0, nz = 0, hit = 0; const where = [];
  const same = (a, b, k, u, ring, at) => {
    const m = 1 - k, x = P[a * 3] * m + P[b * 3] * k, y = P[a * 3 + 1] * m + P[b * 3 + 1] * k, z = P[a * 3 + 2] * m + P[b * 3 + 2] * k, R = ring.length, ux = P[u * 3], uy = P[u * 3 + 1], uz = P[u * 3 + 2]; let best = -1, bi = -1, bs = 0, bt = 0;
    for (let q = 1; q < R - 1; q++) { const c = ring[(at + q) % R], d = ring[(at + q + 1) % R], ax = P[c * 3] - ux, ay = P[c * 3 + 1] - uy, az = P[c * 3 + 2] - uz, bx = P[d * 3] - ux, by = P[d * 3 + 1] - uy, bz = P[d * 3 + 2] - uz, wx = x - ux, wy = y - uy, wz = z - uz;
      const D = nx * (ay * bz - az * by) + ny * (az * bx - ax * bz) + nz * (ax * by - ay * bx); if (D < 1e-12) continue; const s = (nx * (wy * bz - wz * by) + ny * (wz * bx - wx * bz) + nz * (wx * by - wy * bx)) / D, t = (nx * (ay * wz - az * wy) + ny * (az * wx - ax * wz) + nz * (ax * wy - ay * wx)) / D, e = Math.min(s, t, 1 - s - t); if (best < 0 && (bi < 0 || e > best)) { best = e; bi = q; bs = s; bt = t; } }
    if (bi < 0 || best < -1e-4) return false; const c = ring[(at + bi) % R], d = ring[(at + bi + 1) % R], r = 1 - bs - bt; let l = 0;
    for (let q = 0; q < 3; q++) { const w = P[a * 3 + q] * m + P[b * 3 + q] * k - P[u * 3 + q] * r - P[c * 3 + q] * bs - P[d * 3 + q] * bt; l += w * w; } l = Math.sqrt(l); if (l > FAR) return false;
    l = 0; for (let q = 0; q < 3; q++) { const w = N[a * 3 + q] * m + N[b * 3 + q] * k - N[u * 3 + q] * r - N[c * 3 + q] * bs - N[d * 3 + q] * bt; l += w * w; } l = Math.sqrt(l); if (l > LIT) return false;
    l = Math.abs(C[a * 3] * m + C[b * 3] * k - C[u * 3] * r - C[c * 3] * bs - C[d * 3] * bt); if (l > TINT) return false;
    l = Math.max(Math.abs(U[a * 2] * m + U[b * 2] * k - U[u * 2] * r - U[c * 2] * bs - U[d * 2] * bt), Math.abs(U[a * 2 + 1] * m + U[b * 2 + 1] * k - U[u * 2 + 1] * r - U[c * 2 + 1] * bs - U[d * 2 + 1] * bt)); if (l > PAINT) return false; hit = bi; return true; };
  const away = (v) => {
    const ring = ringOf(v); if (!ring) { fixed[v] = 1; return false; } const R = ring.length; if (R > 16) return false; nx = ny = nz = 0;
    for (let q = 0; q < R; q++) { const a = ring[q], b = ring[(q + 1) % R], ax = P[a * 3] - P[v * 3], ay = P[a * 3 + 1] - P[v * 3 + 1], az = P[a * 3 + 2] - P[v * 3 + 2], bx = P[b * 3] - P[v * 3], by = P[b * 3 + 1] - P[v * 3 + 1], bz = P[b * 3 + 2] - P[v * 3 + 2]; nx += ay * bz - az * by; ny += az * bx - ax * bz; nz += ax * by - ay * bx; }
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-9) return false; nx /= l; ny /= l; nz /= l; mark++; for (const a of ring) near[a] = mark;
    tries: for (let at = 0; at < R; at++) { const u = ring[at], list = round[v]; // sewn up from u, one of the corners round it
      for (let q = 1; q < R - 1; q++) { const c = ring[(at + q) % R], d = ring[(at + q + 1) % R], ax = P[c * 3] - P[u * 3], ay = P[c * 3 + 1] - P[u * 3 + 1], az = P[c * 3 + 2] - P[u * 3 + 2], bx = P[d * 3] - P[u * 3], by = P[d * 3 + 1] - P[u * 3 + 1], bz = P[d * 3 + 2] - P[u * 3 + 2], X = ay * bz - az * by, Y = az * bx - ax * bz, Z = ax * by - ay * bx, e = X * nx + Y * ny + Z * nz, h = Math.sqrt(X * X + Y * Y + Z * Z); if (h < 1e-7 || e < 0.9 * h || h < 0.002 * Math.max(ax * ax + ay * ay + az * az, bx * bx + by * by + bz * bz)) continue tries; }
      let both = 0; for (const t of round[u]) for (let k = 0; k < 3; k++) { const o = tris[t * 3 + k]; if (o !== u && o !== v && near[o] === mark && o !== ring[(at + 1) % R] && o !== ring[(at + R - 1) % R]) both++; } if (both) continue; // (they already share an edge on the far side)
      if (!same(v, v, 0, u, ring, at)) continue; let ok = true, m = 0; where[m++] = v; where[m++] = hit; for (let q = 0; q < R && ok; q++) if (q !== at) ok = same(v, ring[q], 0.5, u, ring, at);
      for (let q = 0; q < R && ok; q++) for (const o of lost[list[q]] || []) { ok = same(o, o, 0, u, ring, at); if (!ok) break; where[m++] = o; where[m++] = hit; } if (!ok) continue;
      for (const t of list) { dead[t] = 1; lost[t] = null; for (let k = 0; k < 3; k++) { const o = tris[t * 3 + k]; if (o !== v) { const r = round[o]; r.splice(r.indexOf(t), 1); } } }
      for (let q = 1; q < R - 1; q++) { const t = list[q - 1], c = ring[(at + q) % R], d = ring[(at + q + 1) % R]; dead[t] = 0; tris[t * 3] = u; tris[t * 3 + 1] = c; tris[t * 3 + 2] = d; round[u].push(t); round[c].push(t); round[d].push(t); }
      for (let q = 0; q < m; q += 2) (lost[list[where[q + 1] - 1]] ||= []).push(where[q]); round[v] = null; return true; }
    return false; };
  let gone = 0; for (let pass = 0; pass < 6; pass++) { let n = 0; for (let v = 0; v < V; v++) if (round[v] && !fixed[v] && away(v)) n++; gone += n; if (n < V * 0.01) break; }
  if (!gone) return net;
  const to = new Int32Array(V).fill(-1), out = { p: [], n: [], t: [], c: [], i: [] }; for (let t = 0; t < T; t++) { if (dead[t]) continue; for (let k = 0; k < 3; k++) { const v = tris[t * 3 + k]; if (to[v] < 0) { to[v] = out.p.length / 3; out.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); out.n.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); out.t.push(U[v * 2], U[v * 2 + 1]); out.c.push(C[v * 3], C[v * 3 + 1], C[v * 3 + 2]); } out.i.push(to[v]); } }
  Object.assign(net, out); return net;
}
