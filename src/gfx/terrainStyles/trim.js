// Takes out the points of a finished shape that add nothing: those inside a flat facet and those along a straight crease.
//   trim(geometry, { off }) -> the same geometry with fewer triangles
// off: how far, in metres, the surface may move at most. Cut rock is built on a fine grid but is made of large facets, so without this it would
// cost over ten times as much as soft land. Shade and painting must carry on evenly over a point, or it stays. A point goes everywhere at once (all its
// copies move onto one neighbour), so no crack can open.
import * as THREE from 'three';

export function trim(G, { off = 0.004 } = {}) {
  const pos = G.attributes.position.array, idx = G.index.array, uv = G.attributes.uv.array, col = G.attributes.color.array, n = pos.length / 3, tris = idx.length / 3;
  // points at one place are one point
  const names = new Map(), id = new Int32Array(n), P = [];
  for (let i = 0; i < n; i++) { const k = Math.round(pos[i * 3] * 2e4) + '_' + Math.round(pos[i * 3 + 1] * 2e4) + '_' + Math.round(pos[i * 3 + 2] * 2e4); let v = names.get(k); if (v === undefined) { names.set(k, v = P.length / 3); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } id[i] = v; }
  const m = P.length / 3, T = Int32Array.from(idx), live = new Uint8Array(tris).fill(1), fan = Array.from({ length: m }, () => []), drift = new Float32Array(m), gone = new Uint8Array(m), stale = new Uint8Array(m).fill(1), N = new Float64Array(tris * 3);
  const cross = (a, b, c) => { const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); return [x, y, z, l]; };
  const face = (t) => { const [x, y, z, l] = cross(id[T[t * 3]], id[T[t * 3 + 1]], id[T[t * 3 + 2]]), k = l > 1e-9 ? 1 / l : 0; N[t * 3] = x * k; N[t * 3 + 1] = y * k; N[t * 3 + 2] = z * k; };
  for (let t = 0; t < tris; t++) { const a = id[T[t * 3]], b = id[T[t * 3 + 1]], c = id[T[t * 3 + 2]]; if (a === b || b === c || a === c) { live[t] = 0; continue; } fan[a].push(t); fan[b].push(t); fan[c].push(t); face(t); }
  const corner = (t, v) => (id[T[t * 3]] === v ? 0 : id[T[t * 3 + 1]] === v ? 1 : id[T[t * 3 + 2]] === v ? 2 : -1);
  const round = (v) => { const s = new Set(); for (const t of fan[v]) for (let k = 0; k < 3; k++) s.add(id[T[t * 3 + k]]); s.delete(v); return s; };
  const onto = (v, u, ring) => { // may v go onto u?
    const twins = new Map(); let shared = 0, held = false; // each copy of v and the copy of u it turns into
    for (const t of fan[v]) { const k = corner(t, u); if (k < 0) continue; shared++; const a = T[t * 3 + corner(t, v)], b = T[t * 3 + k]; if (twins.has(a) && twins.get(a) !== b) return null; twins.set(a, b); }
    if (shared !== 2) return null;
    let both = 0; for (const w of round(u)) if (ring.has(w)) both++; if (both !== 2) return null;
    const vx = P[v * 3], vy = P[v * 3 + 1], vz = P[v * 3 + 2], ux = P[u * 3] - vx, uy = P[u * 3 + 1] - vy, uz = P[u * 3 + 2] - vz; let far = 0;
    for (const t of fan[v]) { if (corner(t, u) >= 0) { far = Math.max(far, 0); continue; } const kv = corner(t, v), i = T[t * 3 + kv], j = twins.get(i); if (j === undefined) return null;
      const b = id[T[t * 3 + (kv + 1) % 3]], c = id[T[t * 3 + (kv + 2) % 3]], nx = N[t * 3], ny = N[t * 3 + 1], nz = N[t * 3 + 2], d = Math.abs(ux * nx + uy * ny + uz * nz); if (d > off) return null;
      const [x, y, z, l] = cross(u, b, c); if (l < 1e-7) return null; if (nx * nx + ny * ny + nz * nz > 0.5 && (x * nx + y * ny + z * nz) / l < 0.9985) return null; far = Math.max(far, d);
      // the new triangle that covers the old spot must carry the same shade and the same painting there
      const bx = P[b * 3] - vx, by = P[b * 3 + 1] - vy, bz = P[b * 3 + 2] - vz, cx = P[c * 3] - vx, cy = P[c * 3 + 1] - vy, cz = P[c * 3 + 2] - vz, qx = x / l, qy = y / l, qz = z / l;
      const area = (ax, ay, az, dx, dy, dz) => ((ay * dz - az * dy) * qx + (az * dx - ax * dz) * qy + (ax * dy - ay * dx) * qz) / l, wu = area(bx, by, bz, cx, cy, cz), wb = area(cx, cy, cz, ux, uy, uz), wc = area(ux, uy, uz, bx, by, bz);
      if (wu > -1e-4 && wb > -1e-4 && wc > -1e-4) { held = true; const ib = T[t * 3 + (kv + 1) % 3], ic = T[t * 3 + (kv + 2) % 3]; for (let k = 0; k < 2; k++) if (Math.abs(uv[j * 2 + k] * wu + uv[ib * 2 + k] * wb + uv[ic * 2 + k] * wc - uv[i * 2 + k]) > 0.006) return null; if (Math.abs(col[j * 3] * wu + col[ib * 3] * wb + col[ic * 3] * wc - col[i * 3]) > 0.012) return null; } }
    if (!held || drift[v] + far > off * 1.5) return null; return [twins, drift[v] + far]; };
  for (let pass = 0, cut = Infinity; pass < 12 && cut > m * 0.002; pass++) { cut = 0;
    for (let v = 0; v < m; v++) { if (gone[v] || !stale[v] || !fan[v].length) continue; stale[v] = 0;
      // more than two directions round it: a corner, which stays
      const dirs = []; let many = false; for (const t of fan[v]) { const o = t * 3; if (!N[o] && !N[o + 1] && !N[o + 2]) continue; if (!dirs.some((q) => N[q] * N[o] + N[q + 1] * N[o + 1] + N[q + 2] * N[o + 2] > 0.999)) { dirs.push(o); if (dirs.length > 4) { many = true; break; } } } if (many) continue;
      const ring = round(v), near = [...ring].map((u) => [(P[u * 3] - P[v * 3]) ** 2 + (P[u * 3 + 1] - P[v * 3 + 1]) ** 2 + (P[u * 3 + 2] - P[v * 3 + 2]) ** 2, u]).sort((a, b) => a[0] - b[0]);
      for (const [, u] of near) { const go = onto(v, u, ring); if (!go) continue; const [twins, d] = go;
        for (const t of fan[v]) { if (corner(t, u) >= 0) { live[t] = 0; for (let k = 0; k < 3; k++) { const w = id[T[t * 3 + k]]; if (w !== v) fan[w] = fan[w].filter((x) => x !== t); } } else { const k = t * 3 + corner(t, v); T[k] = twins.get(T[k]); face(t); fan[u].push(t); } }
        fan[v] = []; gone[v] = 1; drift[u] = Math.max(drift[u], d); cut++; stale[u] = 1; for (const w of ring) stale[w] = 1; break; } } }
  // keep what is still used
  const map = new Int32Array(n).fill(-1), out = [], keep = []; for (let t = 0; t < tris; t++) if (live[t]) for (let k = 0; k < 3; k++) { const i = T[t * 3 + k]; if (map[i] < 0) { map[i] = keep.length; keep.push(i); } out.push(map[i]); }
  for (const [name, a] of Object.entries(G.attributes)) { const s = a.itemSize, F = new Float32Array(keep.length * s); keep.forEach((i, j) => { for (let k = 0; k < s; k++) F[j * s + k] = a.array[i * s + k]; }); G.setAttribute(name, new THREE.BufferAttribute(F, s)); }
  G.setIndex(out); return G;
}
