// Where the grass of one piece of land runs on into the grass of another, the two are drawn as one lawn: over a fold, a foot or a small step
// the light turns bit by bit, and the ground itself is a little rounded. Only what is seen: hitboxes stay as they are.
//
//   const meld = meldOf(pieces)      pieces: from placeAll (terrain/landShapes.js). lawn: whether its top is grass
//   meld(net, piece)                 net: { p, n, t, c, i } as in gfx/landBuilder.js, in the frame of the pieces. Splits its triangles where that is needed
//
// Both pieces work out the same lawn from the same heights round a place, so that they meet wherever they overlap or touch. What counts as
// the same lawn: tops that meet, or that miss each other by no more than a slope pushed STEP too far into the land beside it does.
// A real step (a flat top beside a flat one that is lower) stays one, with its own edge.
export const STEP = 0.2, LEVEL = 0.06;
const R = 0.65, RH = 0.35, G = 0.1, TILE = 1, FINE = 0.36, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const DISC = []; { const k = Math.ceil(R / G) + 1; for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) DISC.push([i, j]); }

export function meldOf(pieces) {
  const land = pieces.filter((p) => !p.pipe); if (land.filter((p) => p.lawn).length < 2) return null;
  const tiles = new Map(), nodes = new Map(), key = (i, j) => i * 1048583 + j, steep = (n) => Math.min(2, Math.hypot(n[0], n[2]) / Math.max(0.05, n[1])); // (steeper than that it is a wall)
  // the pieces that lie in or near a square metre, null: at most one, so nothing meets there
  const tile = (x, z) => { const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = key(i, j); let t = tiles.get(k); if (t !== undefined) return t; const cx = (i + 0.5) * TILE, cz = (j + 0.5) * TILE, r = TILE * 0.71 + R + G;
    t = land.filter((p) => Math.hypot(p.x - cx, p.z - cz) < p.far + r && p.plan(cx, cz) < r); if (t.length < 2 || !t.some((p) => p.lawn)) t = null; tiles.set(k, t); return t; };
  // the lawns at a point of the grid, highest first: [height, tilt x, tilt z, steepness, piece]
  const node = (i, j, near) => { const k = key(i, j); let a = nodes.get(k); if (a) return a; const x = i * G, z = j * G; a = []; const here = near.filter((p) => p.plan(x, z) < 0.01).map((p) => ({ p, y: p.top(x, z), low: p.low(x, z) }));
    for (const { p, y } of here) { if (!p.lawn) continue; const n = p.normal(x, z), s = steep(n); if (here.some((o) => o.p !== p && o.low < y - 0.001 && o.y > y + (o.p.lawn ? LEVEL + STEP * (s + steep(o.p.normal(x, z))) : 0.005))) continue; a.push([y, n, s, p]); }
    a.sort((u, v) => v[0] - u[0]); nodes.set(k, a); return a; };
  // how much the lawn at a place lies off this piece's own top, and which way it looks. null: this piece alone
  const lawnAt = (piece, x, z) => {
    const near = tile(x, z); if (!near || !near.includes(piece)) return null; // (wall: nor does the ground bend where it is about upright)
    const y = piece.top(x, z), n = piece.normal(x, z), s = steep(n), gx = -n[0] / Math.max(0.05, n[1]), gz = -n[2] / Math.max(0.05, n[1]), wall = clamp(2 * Math.hypot(gx, gz) - 2, 0, 1), I = Math.round(x / G), J = Math.round(z / G);
    let W = 0, V = 0, up = 0, nx = 0, ny = 0, nz = 0, met = false;
    for (const [di, dj] of DISC) { const i = I + di, j = J + dj, dx = i * G - x, dz = j * G - z, q = (dx * dx + dz * dz) / (R * R); if (q >= 1) continue; const w = (1 - q) ** 2, v = q * R * R < RH * RH ? (1 - q * R * R / (RH * RH)) ** 2 : 0, r = Math.sqrt(q) * R; W += w; V += v;
      const a = node(i, j, near), own = a.some((c) => c[3] === piece), flat = y + gx * dx + gz * dz; let c = null; for (const o of a) if (o[3] === piece || Math.abs(o[0] - flat) <= LEVEL + (o[2] + s) * (r + STEP)) { c = o; break; }
      if (!c || c[3] === piece) { nx += w * n[0]; ny += w * n[1]; nz += w * n[2]; continue; } met = true; nx += w * c[1][0]; ny += w * c[1][1]; nz += w * c[1][2]; if (v) up += v * clamp(3 - 2 * c[2], 0, 1) * (c[0] - (own ? piece.top(i * G, j * G) : flat)); }
    if (!met) return null; const l = Math.hypot(nx, ny, nz) || 1; if (Math.abs(up) < 0.002 * V && (nx * n[0] + ny * n[1] + nz * n[2]) / l > 0.9998) return null; return { up: V ? up / V * (1 - wall) : 0, n: [nx / l, ny / l, nz / l], own: n };
  };

  return (net, piece) => {
    if (!piece.lawn) return net; const { p: P, n: N, t: T, c: C } = net, seen = [], at = (i) => (seen[i] === undefined ? (seen[i] = lawnAt(piece, P[i * 3], P[i * 3 + 2])) : seen[i]);
    const wants = new Map(), half = new Map(), id = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
    const long = (a, b) => { const k = id(a, b); let w = wants.get(k); if (w !== undefined) return w; const ax = P[a * 3], az = P[a * 3 + 2], dx = P[b * 3] - ax, dz = P[b * 3 + 2] - az, l = Math.hypot(dx, dz); w = false;
      if (l > 1.4) { const m = Math.ceil(l / 0.5); for (let q = 0; q <= m && !w; q++) w = !!tile(ax + dx * q / m, az + dz * q / m); } else if (l > FINE) w = !!(at(a) || at(b) || lawnAt(piece, ax + dx / 2, az + dz / 2) || l > 0.7 && (lawnAt(piece, ax + dx / 4, az + dz / 4) || lawnAt(piece, ax + dx * 0.75, az + dz * 0.75)));
      wants.set(k, w); return w; };
    const mid = (a, b) => { const k = id(a, b); let m = half.get(k); if (m !== undefined) return m; m = P.length / 3; const v = [0, 1, 2].map((q) => N[a * 3 + q] + N[b * 3 + q]), l = Math.hypot(...v) || 1; for (let q = 0; q < 3; q++) { P.push((P[a * 3 + q] + P[b * 3 + q]) / 2); N.push(v[q] / l); C.push((C[a * 3 + q] + C[b * 3 + q]) / 2); } T.push((T[a * 2] + T[b * 2]) / 2, (T[a * 2 + 1] + T[b * 2 + 1]) / 2); half.set(k, m); return m; };
    // An edge is split for both triangles that share it, or for neither, so no gaps open. A triangle is always split across its longest edge first,
    // which keeps them well shaped and comes to an end
    const span = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), longest = (a, b, c) => { const l = [span(a, b), span(b, c), span(c, a)], k = [id(a, b), id(b, c), id(c, a)]; let m = 0; for (const q of [1, 2]) if (l[q] > l[m] + 1e-9 || l[q] > l[m] - 1e-9 && k[q] > k[m]) m = q; return m; };
    let todo = []; for (let i = 0; i < net.i.length; i += 3) { const [a, b, c] = [net.i[i], net.i[i + 1], net.i[i + 2]]; if (a !== b && b !== c && c !== a) todo.push([a, b, c, longest(a, b, c)]); }
    const out = [];
    while (todo.length) { const cut = new Set(); for (const [a, b, c] of todo) for (const [p, q] of [[a, b], [b, c], [c, a]]) if (long(p, q)) cut.add(id(p, q)); if (!cut.size) break;
      for (let more = true; more;) { more = false; for (const t of todo) { const k = [id(t[0], t[1]), id(t[1], t[2]), id(t[2], t[0])]; if (!cut.has(k[t[3]]) && (cut.has(k[0]) || cut.has(k[1]) || cut.has(k[2]))) { cut.add(k[t[3]]); more = true; } } }
      const next = []; for (const t of todo) { const m = t[3], p = t[m], q = t[(m + 1) % 3], r = t[(m + 2) % 3]; if (!cut.has(id(p, q))) { next.push(t); continue; } const u = mid(p, q);
        for (const [a, b, c] of [[r, p, u], [q, r, u]]) { if (cut.has(id(a, b))) { const v = mid(a, b); next.push([a, v, c, longest(a, v, c)], [v, b, c, longest(v, b, c)]); } else next.push([a, b, c, longest(a, b, c)]); } }
      todo = next; }
    for (const t of todo) out.push(t[0], t[1], t[2]); net.i = out;
    for (let i = 0; i < P.length / 3; i++) { const m = at(i); if (!m) continue; const x = P[i * 3], z = P[i * 3 + 2], deep = piece.top(x, z) - P[i * 3 + 1], k = clamp(2 - deep / 0.45, 0, 1), up = clamp(N[i * 3] * m.own[0] + N[i * 3 + 1] * m.own[1] + N[i * 3 + 2] * m.own[2], 0, 1) * k; P[i * 3 + 1] += clamp(m.up, -0.2, 0.2) * k;
      const v = [0, 1, 2].map((q) => N[i * 3 + q] + up * (m.n[q] - m.own[q])), l = Math.hypot(...v) || 1; for (let q = 0; q < 3; q++) N[i * 3 + q] = v[q] / l; }
    return net;
  };
}
