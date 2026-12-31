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
const R = 0.65, RH = 0.35, G = 0.13, TILE = 8 * G, FINE = 0.36, BEND = 0.06, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const DISC = []; { const k = Math.ceil(R / G) + 1; for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) if (Math.hypot(Math.max(0, Math.abs(i) - 0.5), Math.max(0, Math.abs(j) - 0.5)) * G < R) DISC.push(i, j); }

export function meldOf(pieces) {
  const land = pieces.filter((p) => !p.pipe); if (land.filter((p) => p.lawn).length < 2) return null;
  const tiles = new Map(), nodes = new Map(), key = (i, j) => i * 1048583 + j, steep = (n) => Math.min(2, Math.hypot(n[0], n[2]) / Math.max(0.05, n[1])); // (steeper than that it is a wall)
  // (a wall of grass that stands about upright meets the ground in a plain corner, as a block's does)
  const upright = (n) => clamp((Math.hypot(n[0], n[2]) / Math.max(0.02, n[1]) - 1.3) / 1.5, 0, 1);
  // the lawns that lie under other land all over a square metre and round it do not count there. (Far enough under it that no slope of either makes up for it)
  const buried = (o, list, cx, cz, r) => o.lawn && list.some((p) => { if (p === o || p.at > -r) return false; const far = p.p.shape.even && o.p.shape.even ? LEVEL + 0.001 : LEVEL + STEP * 4 + 0.2;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = cx + i * r / 2, z = cz + j * r / 2, y = o.p.top(x, z); if (p.p.low(x, z) > y - 0.001 || p.p.top(x, z) < y + far) return false; } return true; });
  // level tops that are just as high, or a real step apart: there is nothing to blend among those
  const apart = (list) => { const l = list.filter((p) => p.lawn); if (!l.every((p) => p.shape.even)) return false; const y = l.map((p) => p.base + p.shape.height(0, 0)).sort((a, b) => a - b); return y.every((v, i) => !i || v - y[i - 1] < 0.001 || v - y[i - 1] > LEVEL + 0.001); };
  // the pieces that lie in or near a square of about a metre, null: at most one, or nothing meets there
  const tile = (x, z) => { const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = key(i, j); let t = tiles.get(k); if (t !== undefined) return t; const cx = (i + 0.5) * TILE, cz = (j + 0.5) * TILE, r = TILE * 0.71 + R + G;
    t = land.filter((p) => Math.hypot(p.x - cx, p.z - cz) < p.far + r).map((p) => ({ p, lawn: p.lawn, at: p.plan(cx, cz) })).filter((o) => o.at < r); if (t.length > 1) t = t.filter((o) => !buried(o, t, cx, cz, r)); t = t.map((o) => o.p); if (t.length < 2 || !t.some((p) => p.lawn) || apart(t)) t = null; tiles.set(k, t); return t; };
  // the lawns at a point of the grid, highest first. climb: how much it rises in a metre, wall: how upright it is, sure: how surely it is there
  let page = null, pageAt = null; // (kept in pages of 64 x 64: the same few are asked for again and again)
  const node = (i, j, near) => { const k = key(i >> 6, j >> 6), o = (i & 63) << 6 | j & 63; if (k !== pageAt) { page = nodes.get(k); if (!page) nodes.set(k, page = new Array(4096)); pageAt = k; } let a = page[o]; if (a) return a; const x = i * G, z = j * G; a = []; const here = []; for (const p of near) { const at = p.plan(x, z); if (at < 0.01) here.push({ p, at, y: p.top(x, z), low: p.low(x, z), n: null }); }
    const tilt = (o) => (o.n ||= o.p.normal(x, z)), over = (o, u) => { if (o === u || o.low >= u.y - 0.001) return false; const up = o.y - u.y; return o.p.lawn ? up > LEVEL && (up > LEVEL + STEP * 4 || up > LEVEL + STEP * (steep(tilt(u)) + steep(tilt(o)))) : up > 0.005; };
    for (const u of here) { if (!u.p.lawn || here.some((q) => over(q, u))) continue; const n = tilt(u); a.push({ y: u.y, nx: n[0], ny: n[1], nz: n[2], steep: steep(n), piece: u.p, sure: clamp(-u.at / G, 0, 1), climb: Math.sqrt(n[0] * n[0] + n[2] * n[2]) / Math.max(0.02, n[1]), wall: upright(n) }); }
    if (a.length > 1) a.sort((u, v) => v.y - u.y); page[o] = a; return a; };
  // what is known of the lawns in a square of 2 x 2 points, from one of them: [piece, lowest, highest, steepest] each. And, for everything in reach of such a square,
  // the pieces that meet another one there: one that goes on from it, and not just as level as it is. null: none do
  const squares = new Map(), cells = new Map(), HALF = 2 * G, REACH = Math.ceil(R / HALF) + 1, NONE = [];
  const square = (i, j) => { const k = key(i, j); let c = squares.get(k); if (c) return c; const near = tile((i + 0.5) * HALF, (j + 0.5) * HALF); c = near ? [] : NONE;
    if (near) for (const l of node(2 * i, 2 * j, near)) gather(c, l.piece, l.y, l.y, l.steep); squares.set(k, c); return c; };
  const gather = (c, piece, lo, hi, s) => { for (const o of c) if (o[0] === piece) { if (lo < o[1]) o[1] = lo; if (hi > o[2]) o[2] = hi; if (s > o[3]) o[3] = s; return; } c.push([piece, lo, hi, s]); };
  const meets = (x, z) => { const i = Math.floor(x / HALF), j = Math.floor(z / HALF), k = key(i, j); let c = cells.get(k); if (c !== undefined) return c; if (!tile(x, z)) { cells.set(k, null); return null; } const all = [];
    for (let a = -REACH; a <= REACH; a++) for (let b = -REACH; b <= REACH; b++) { if (a * a + b * b > (REACH + 0.5) ** 2) continue; for (const l of square(i + a, j + b)) gather(all, l[0], l[1], l[2], l[3]); }
    c = null; for (const u of all) if (all.some((o) => o !== u && Math.max(u[1] - o[2], o[1] - u[2]) <= LEVEL + (u[3] + o[3]) * (2 * R + STEP + HALF) && (u[3] > 0.001 || o[3] > 0.001 || Math.abs(u[1] - o[1]) > 0.001))) (c ||= new Set()).add(u[0]);
    cells.set(k, c); return c; };
  // how much the lawn at a place lies off this piece's own top, and which way it looks. null: this piece alone
  const lawnAt = (piece, x, z) => {
    if (!meets(x, z)?.has(piece)) return null; const near = tile(x, z); if (!near) return null; // (wall: nor does the ground bend where it is about upright)
    const y = piece.top(x, z), n = piece.normal(x, z), s = steep(n), mine = upright(n), gx = -n[0] / Math.max(0.05, n[1]), gz = -n[2] / Math.max(0.05, n[1]), wall = clamp(2 * Math.hypot(gx, gz) - 2, 0, 1), I = Math.round(x / G), J = Math.round(z / G);
    let W = 0, V = 0, up = 0, nx = 0, ny = 0, nz = 0, met = false; const n0 = n[0], n1 = n[1], n2 = n[2];
    for (let d = 0; d < DISC.length; d += 2) { const i = I + DISC[d], j = J + DISC[d + 1], dx = i * G - x, dz = j * G - z, rr = dx * dx + dz * dz, q0 = rr / (R * R); if (q0 >= 1) continue; const w = (1 - q0) * (1 - q0), v = rr < RH * RH ? (1 - rr / (RH * RH)) ** 2 : 0; W += w; V += v;
      const a = node(i, j, near); if (!a.length || a.length === 1 && a[0].piece === piece) { nx += w * n0; ny += w * n1; nz += w * n2; continue; }
      const r = Math.sqrt(rr), flat = y + gx * dx + gz * dz, reach = r + STEP; let left = 1, last = a.length - 1; while (last >= 0 && !(a[last].piece === piece || Math.abs(a[last].y - flat) <= LEVEL + (a[last].steep + s) * reach)) last--;
      if (last < 0) { nx += w * n0; ny += w * n1; nz += w * n2; continue; }
      // the highest lawn that goes on from here. Towards its outer edge the one below shows through, or the grid would show as teeth along a steep foot
      for (let q = 0; q <= last && left > 0; q++) { const c = a[q]; if (q < last && !(c.piece === piece || Math.abs(c.y - flat) <= LEVEL + (c.steep + s) * reach)) continue; const part = q === last ? left : left * c.sure, u = w * part; left -= part; if (part <= 0) continue;
        if (c.piece === piece) { nx += u * n0; ny += u * n1; nz += u * n2; continue; } met = true;
        // how high a place is above it counts as well as how far to the side, or the light of the ground would climb a steep wall: but not what its own steepness makes up for
        const high = Math.max(0, Math.abs(c.y - y) - c.climb * r - 0.02), e = Math.max(0, 1 - q0 - high * high / (R * R)), h = part * e * e * (1 - Math.max(mine, c.wall)), k = u - h;
        nx += h * c.nx + k * n0; ny += h * c.ny + k * n1; nz += h * c.nz + k * n2; if (v) { let own = flat; for (const o of a) if (o.piece === piece) own = o.y; up += v * part * clamp(3 - 2 * c.steep, 0, 1) * (c.y - own); } } }
    if (!met) return null; const l = Math.hypot(nx, ny, nz) || 1; if (Math.abs(up) < 0.002 * V && (nx * n[0] + ny * n[1] + nz * n[2]) / l > 0.9998) return null; return { up: V ? up / V * (1 - wall) : 0, n: [nx / l, ny / l, nz / l], own: n };
  };

  const meld = (net, piece) => {
    if (!piece.lawn) return net; const { p: P, n: N, t: T, c: C } = net, seen = [], at = (i) => (seen[i] === undefined ? (seen[i] = piece.top(P[i * 3], P[i * 3 + 2]) - P[i * 3 + 1] > 0.9 ? null : lawnAt(piece, P[i * 3], P[i * 3 + 2])) : seen[i]);
    const wants = new Map(), half = new Map(), halfway = new Map(), // (what was found halfway along an edge is there for the point that comes there)
       id = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
    const between = (k, a, b) => { let m = halfway.get(k); if (m === undefined) halfway.set(k, m = lawnAt(piece, (P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2)); return m; };
    // whether what is halfway along an edge is not halfway between what is at its ends: only there a finer one is any use
    const curved = (a, m, b) => { if (!a && !m && !b) return false; let d = 0; for (let q = 0; q < 3; q++) d += Math.abs((m ? 2 * (m.n[q] - m.own[q]) : 0) - (a ? a.n[q] - a.own[q] : 0) - (b ? b.n[q] - b.own[q] : 0)); return d > BEND || Math.abs((m ? 2 * m.up : 0) - (a?.up || 0) - (b?.up || 0)) > 0.012; };
    const long = (a, b) => { const k = id(a, b); let w = wants.get(k); if (w !== undefined) return w; const ax = P[a * 3], az = P[a * 3 + 2], dx = P[b * 3] - ax, dz = P[b * 3 + 2] - az, l = Math.hypot(dx, dz, P[b * 3 + 1] - P[a * 3 + 1]), fine = l > 1.5 * Math.hypot(dx, dz) ? FINE * 0.5 : FINE; w = false;
      if (l > 1.4) { const m = Math.ceil(l / 0.5); for (let q = 0; q <= m && !w; q++) w = !!meets(ax + dx * q / m, az + dz * q / m)?.has(piece); } else if (l > fine) w = l < 0.75 && fine === FINE ? curved(at(a), between(k, a, b), at(b)) : !!(at(a) || at(b) || between(k, a, b) || l > 0.7 && (lawnAt(piece, ax + dx / 4, az + dz / 4) || lawnAt(piece, ax + dx * 0.75, az + dz * 0.75)));
      wants.set(k, w); return w; };
    const mid = (a, b) => { const k = id(a, b); let m = half.get(k); if (m !== undefined) return m; m = P.length / 3; const v = [0, 1, 2].map((q) => N[a * 3 + q] + N[b * 3 + q]), l = Math.hypot(...v) || 1; for (let q = 0; q < 3; q++) { P.push((P[a * 3 + q] + P[b * 3 + q]) / 2); N.push(v[q] / l); C.push((C[a * 3 + q] + C[b * 3 + q]) / 2); } T.push((T[a * 2] + T[b * 2]) / 2, (T[a * 2 + 1] + T[b * 2 + 1]) / 2); half.set(k, m); if (halfway.has(k)) seen[m] = halfway.get(k); return m; };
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
    for (let i = 0; i < P.length / 3; i++) { const m = at(i); if (!m) continue; C[i * 3 + 2] = C[i * 3 + 1] + 1; /* (for the shadow, see terrainMaterial.js) */ const x = P[i * 3], z = P[i * 3 + 2], deep = piece.top(x, z) - P[i * 3 + 1], k = clamp(2 - deep / 0.45, 0, 1), up = clamp(N[i * 3] * m.own[0] + N[i * 3 + 1] * m.own[1] + N[i * 3 + 2] * m.own[2], 0, 1) * k; P[i * 3 + 1] += clamp(m.up, -0.2, 0.2) * k;
      const v = [0, 1, 2].map((q) => N[i * 3 + q] + up * (m.n[q] - m.own[q])), l = Math.hypot(...v) || 1; for (let q = 0; q < 3; q++) N[i * 3 + q] = v[q] / l; }
    return net;
  };
  // how far the grass of a piece is drawn below its own top at a place: a wall of earth under it has to stay as far down
  meld.drop = (piece, x, z) => (piece.lawn ? clamp(-(lawnAt(piece, x, z)?.up || 0), 0, 0.2) : 0);
  return meld;
}
