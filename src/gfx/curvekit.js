// Stream D owns. Geometry + collider helpers for curved / swept terrain (curved paths, banked turns, spirals, S-curves).
//
// sweepGeo(f, n, m, opts) -> BufferGeometry with groups [0: top, 1: sides+bottom+caps] (use with [topMat, sideMat]).
//   f(t, s) -> [x, top, z, bottom]  t in [0,1] along the path, s in [-1,1] across it. Winding assumes the +s direction is
//   (tz, -tx) for path direction (tx, tz) (e.g. heading +Z, +s points to +X); flip s otherwise.
//   opts: {topTile=2, sideTile=2, vTile=4, bottomV=0.125, caps=true, scale=1 (V1-08: number | [sx,sy,sz] part scale, so UVs are
//   measured in WORLD metres and the pattern keeps its density when the part is scaled)}
//   Top UVs are world-planar (x,z)/topTile so checker textures line up with blocks; side V = 1 - depth/vTile like meshkit.terrain.
// V1-08 additions (ribbons, terrain_ribbon):
// sweepProfileGeo(P, R, U, loopsAt(i), {scale, topTile, sideTile, caps, closedPath}) -> BufferGeometry, groups [0 top, 1 rest].
//   P/R/U: per-sample centre / right / up ([x,y,z] arrays, terrain/ribbon.js samplePath + ribbonFrames); loopsAt(i) -> profile
//   loops (ribbon.profileLoops shape: {pts:[[l,y]], top:[bool], inner}), same point count for every i. U runs along each profile
//   loop, V along the path, both in scaled metres / tile. Open paths get end caps (tube caps are rings).
// pathPoints(P, R, U, S, pitch, l, y) -> [{pos:[x,y,z], yaw, i}] evenly spaced points at lateral l / height y (posts, kerbs, pillars).
// cylChain(samples, r, {y0, h, top, bottom, flags}) -> ColliderDesc[]: overlapping circular prisms along a path.
//   samples: [[x,z], ...] centre points (local part space). top/bottom: (x, z) => absolute local height (optional; flat if
//   missing). Heights are turned into the Collider's fraction-of-h top()/bottom() functions per cylinder.
// arcSamples(cx, cz, R, a0, a1, spacing) -> [[x,z,theta], ...] evenly spaced along an arc (angles in radians, x=cos, z=sin).
import * as THREE from 'three';

export function sweepGeo(f, n, m, { topTile = 2, sideTile = 2, vTile = 4, bottomV = 0.125, caps = true, scale = 1, lip = vTile >= 3 } = {}) {
  const pos = [], uv = [], idx = [];
  const [sx, sy, sz] = Array.isArray(scale) ? scale.map((v) => Math.abs(+v) || 1) : [Math.abs(+scale) || 1, Math.abs(+scale) || 1, Math.abs(+scale) || 1];
  const groups = [];
  let vcount = 0;
  const P = (t, s) => f(t, s);
  const push = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); return vcount++; };
  // ---- top grid
  const g0 = idx.length;
  // S3: the top is projected from above (u = x, v = -z), which stretches the pattern on a hump or a ramp in proportion to its
  // slope (a [1,4,1] bumpy road: 0.72 density). C[i] adds, row by row along the centre line, the surface length the plan view
  // misses, in the direction v already runs there: exact on straight ramps / humps, zero on flat curves, no shear across a row.
  const C = new Float64Array(n + 1), Cu = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) {
    const [x0, y0, z0] = P((i - 1) / n, 0), [x1, y1, z1] = P(i / n, 0);
    const dxz = Math.hypot((x1 - x0) * sx, (z1 - z0) * sz), d3 = Math.hypot(dxz, (y1 - y0) * sy);
    const ex = dxz > 1e-9 ? (d3 - dxz) / dxz : 0; // p1_texture: split along the path's own direction (a path along X was stretched in v)
    C[i] = C[i - 1] + (Math.sign(-(z1 - z0)) || 0) * ex * Math.abs((z1 - z0) * sz) / topTile; Cu[i] = Cu[i - 1] + (Math.sign(x1 - x0) || 0) * ex * Math.abs((x1 - x0) * sx) / topTile;
  }
  const grid = (bottom) => {
    const base = vcount;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const t = i / n, s = -1 + (2 * j) / m; const [x, top, z, bot] = P(t, s);
      if (bottom) push(x, bot, z, (x * sx) / sideTile, (z * sz) / vTile - 512); else push(x, top, z, (x * sx) / topTile + Cu[i], (-z * sz) / topTile + C[i]); // p1_texture: undersides planar (was one constant V: streaks); far below 0.5 so a lip soil repeats its body
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = base + i * (m + 1) + j, b = a + 1, c = a + (m + 1), d = c + 1;
      if (bottom) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  };
  grid(false);
  groups.push([g0, idx.length - g0, 0]);
  const g1 = idx.length;
  grid(true);
  // ---- side walls (s = -1 and s = +1)
  // p1_texture: the old V = depth below the top sheared the texture wherever the top edge climbs (spiral ramps, bumpy roads,
  // rising curves) and smeared it on tall walls. Now (like meshkit.terrain): a lip soil keeps a LIP band that follows the top
  // edge (u along the edge, v = perpendicular depth: isometric), and everything below is planar in world height (the material
  // repeats a soil body past 4 m); other textures are planar on the whole wall.
  let Hmax = -Infinity; for (let i = 0; i <= n; i++) for (const side of [-1, 1]) Hmax = Math.max(Hmax, P(i / n, side)[1] * sy);
  const bodyV = (yw) => (lip ? (yw - Hmax) / vTile - 0.5 : 1 + (yw - Hmax) / vTile);
  for (const side of [-1, 1]) {
    const base = vcount; const S = []; let len = 0, len3 = 0, prev = null;
    for (let i = 0; i <= n; i++) { const q = P(i / n, side); if (prev) { const dh = Math.hypot((q[0] - prev[0]) * sx, (q[2] - prev[2]) * sz); len += dh; len3 += Math.hypot(dh, (q[1] - prev[1]) * sy); } S.push([q, len, len3]); prev = q; }
    for (let i = 0; i <= n; i++) {
      const [[x, top, z, bot], h, h3] = S[i]; const sg = side > 0 ? 1 : -1;
      const A = S[Math.max(0, i - 1)], B = S[Math.min(n, i + 1)]; const dl = B[1] - A[1];
      const k = dl > 1e-6 ? Math.max(-50, Math.min(50, ((B[0][1] - A[0][1]) * sy) / dl)) * sg : 0; const c = 1 / Math.sqrt(1 + k * k);
      const depth = Math.max(0, top - bot) * sy, dB = lip ? Math.min(depth, 0.5 / c) : 0, yB = top - dB / sy;
      push(x, top, z, lip ? (sg * h3) / sideTile : (sg * h) / sideTile, lip ? 1 : bodyV(top * sy));
      push(x, yB, z, (sg * h3 - dB * c * k) / sideTile, 1 - (dB * c) / vTile); // band row, edge mapping (lip strip)
      push(x, yB, z, (sg * h) / sideTile, bodyV(yB * sy)); // band row, body mapping
      push(x, bot, z, (sg * h) / sideTile, bodyV(bot * sy));
    }
    for (let i = 0; i < n; i++) {
      const o = base + i * 4;
      for (const [a, b] of [[0, 1], [2, 3]]) { const qa = o + a, qb = o + b, qc = o + 4 + a, qd = o + 4 + b; if (side > 0) idx.push(qa, qc, qb, qb, qc, qd); else idx.push(qa, qb, qc, qb, qd, qc); }
    }
  }
  // ---- end caps
  if (caps) for (const t of [0, 1]) {
    const base = vcount; const [x0, , z0] = P(t, -1), [x1, , z1] = P(t, 1); const w = Math.hypot((x1 - x0) * sx, (z1 - z0) * sz);
    for (let j = 0; j <= m; j++) {
      const s = -1 + (2 * j) / m; const [x, top, z, bot] = P(t, s); const u = (((s + 1) / 2) * w) / sideTile;
      push(x, top, z, u, 1); push(x, bot, z, u, 1 - (Math.max(0, top - bot) * sy) / vTile);
    }
    for (let j = 0; j < m; j++) {
      const a = base + j * 2, b = a + 1, c = a + 2, d = a + 3;
      if (t === 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  groups.push([g1, idx.length - g1, 1]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  for (const [s, c, mi] of groups) geo.addGroup(s, c, mi);
  geo.computeVertexNormals();
  return steepTops(geo, [sx, sy, sz], [{ start: g0, count: g1 - g0, ut: topTile, vt: topTile, off: 0 }, { start: g1, count: idx.length - g1, ut: sideTile, vt: vTile, off: -512 }]);
}
// Curved strips normally use continuous path coordinates. Near a tight inside
// turn, or where a fill tapers to nothing, that chart can collapse or shear.
// Test its two tangent lengths and area in metres. Only damaged faces need a
// separate planar chart. Keep the existing smoothed normals across UV seams.
function steepTops(geo, [sx, sy, sz], ranges) {
  const I = geo.index.array, P = geo.attributes.position.array, U = geo.attributes.uv.array;
  const e = new THREE.Vector3(), f = new THREE.Vector3(), n = new THREE.Vector3();
  let result;
  for (const { start, count, ut, vt, off } of ranges) {
    for (let i = start; i < start + count; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2];
      e.set((P[b*3]-P[a*3])*sx, (P[b*3+1]-P[a*3+1])*sy, (P[b*3+2]-P[a*3+2])*sz);
      f.set((P[c*3]-P[a*3])*sx, (P[c*3+1]-P[a*3+1])*sy, (P[c*3+2]-P[a*3+2])*sz);
      const area = n.crossVectors(e, f).length();
      if (area < 1e-10) continue;
      const u = (U[b*2]-U[a*2])*ut, v = (U[b*2+1]-U[a*2+1])*vt;
      const w = (U[c*2]-U[a*2])*ut, h = (U[c*2+1]-U[a*2+1])*vt;
      const mapped = Math.abs(u*h - v*w);
      const energy = e.lengthSq()*(w*w+h*h) + f.lengthSq()*(u*u+v*v) - 2*e.dot(f)*(u*w+v*h);
      if (mapped > area * 0.42 && mapped < area * 2.4 && energy < 2.4 * mapped * area) continue;
      result ||= geo.toNonIndexed();
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      const horizontal = ay >= Math.max(ax, az);
      for (let j = i; j < i + 3; j++) {
        const q = I[j]*3, x = P[q]*sx, y = P[q+1]*sy, z = P[q+2]*sz;
        result.attributes.uv.setXY(j, (horizontal || az >= ax ? x : z)/ut, (horizontal ? -z : y)/vt + off);
      }
    }
  }
  return result || geo;
}

export function arcSamples(cx, cz, R, a0, a1, spacing) {
  const len = Math.abs(a1 - a0) * R; const k = Math.max(1, Math.ceil(len / spacing));
  const out = [];
  for (let i = 0; i <= k; i++) { const a = a0 + ((a1 - a0) * i) / k; out.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R, a]); }
  return out;
}

export function cylChain(samples, r, { y0 = 0, h = 1, top = null, bottom = null, flags = {} } = {}) {
  const H = Math.max(0.01, h);
  return samples.map(([x, z]) => {
    const d = { shape: 'cyl', offset: [x, y0, z], radius: r, h: H, flags: { solid: true, ...flags } };
    if (top) d.top = (u, v) => (top(x + u * r, z + v * r) - y0) / H;
    if (bottom) d.bottom = (u, v) => (bottom(x + u * r, z + v * r) - y0) / H;
    return d;
  });
}

// strips of boxes approximating a quarter disc of radius R whose square corner is at local (-R/2, -R/2)
// (i.e. a footprint R x R centred on the origin, rounded at the +X+Z corner)
export function quarterDiscBoxes(R, h, strips = 8, flags = {}) {
  const out = []; const w = R / strips;
  for (let i = 0; i < strips; i++) {
    const xOut = (i + 1) * w; const depth = Math.sqrt(Math.max(0, R * R - xOut * xOut)) + (i === strips - 1 ? 0 : 0);
    const dd = Math.max(w * 0.5, (depth + Math.sqrt(Math.max(0, R * R - (i * w) ** 2))) / 2 - 0.02);
    out.push({ shape: 'box', offset: [-R / 2 + i * w + w / 2, 0, -R / 2 + dd / 2], half: [w / 2, dd / 2], h, flags: { solid: true, ...flags } });
  }
  return out;
}

// Colliders for a path of width w: pt(t) -> [x, z] centre line (t in [0,1]). Main chain of r=w/2 cylinders inset from the
// ends (so they don't bulge past the end caps) plus a row of small cylinders along each end edge to square the corners.
export function pathChain(pt, w, opts = {}) {
  const N = 160, cum = [0], P = [pt(0)];
  for (let i = 1; i <= N; i++) { const p = pt(i / N); cum.push(cum[i - 1] + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1])); P.push(p); }
  const len = cum[N];
  const at = (d) => { // point + unit direction at arc length d
    d = Math.max(0, Math.min(len, d)); let i = 1; while (i < N && cum[i] < d) i++;
    const k = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    const x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, z = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k;
    const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], l = Math.hypot(dx, dz) || 1;
    return [x, z, dx / l, dz / l];
  };
  const r = w / 2, main = [];
  if (len <= 2 * r) main.push(at(len / 2));
  else { const k = Math.max(1, Math.ceil((len - 2 * r) / (w / 3))); for (let i = 0; i <= k; i++) main.push(at(r + ((len - 2 * r) * i) / k)); }
  const small = [];
  for (const [d, sgn] of [[0, 1], [len, -1]]) {
    const [x, z, tx, tz] = at(d); const sx = tz, sz = -tx;
    for (const k of [-2 / 3, 0, 2 / 3]) small.push([x + sx * k * r + tx * sgn * (r / 3), z + sz * k * r + tz * sgn * (r / 3)]);
  }
  return [...cylChain(main, r, opts), ...cylChain(small, r / 3, opts)];
}

// ---------------------------------------------------------------- V1-08: profile sweeps (terrain_ribbon)
export function sweepProfileGeo(P, R, U, loopsAt, { scale = 1, topTile = 2, sideTile = 2, vTile = sideTile, caps = true, closedPath = false } = {}) {
  const k = Math.abs(Array.isArray(scale) ? scale[0] : scale) || 1;
  const n = P.length; const pos = [], uv = [], idxTop = [], idxSide = [], topV = [], botV = []; let vc = 0;
  const loops0 = loopsAt(0);
  const S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
  const all = Array.from({ length: n }, (_, i) => loopsAt(i));
  const at = (i, l, y) => [P[i][0] + R[i][0] * l + U[i][0] * y, P[i][1] + R[i][1] * l + U[i][1] * y, P[i][2] + R[i][2] * l + U[i][2] * y];
  // p2_reds (p1_texture): tops of a path that curves sideways (banked turns, spirals, wall rides, bowls) are mapped CONFORMALLY:
  // a line at lateral offset l is (1 - kappa * l) times as long as the centre line (kappa = the path's sideways curvature,
  // dT/ds . R), so U runs as the integral of dl / (1 - kappa * l) while V keeps the centre length: square texels everywhere
  // (they only grow / shrink across a wide road instead of being squeezed along its inside edge). kappa is smoothed along the
  // path over about the road's half width so a turn's entry does not shear one row of the deck.
  const kap = new Float64Array(n), tor = new Float64Array(n);
  if (n > 2) {
    const T = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l]; });
    const raw = new Float64Array(n), rawT = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); const ds = S[b] - S[a]; if (!(ds > 1e-6)) continue; const d = [T[b][0] - T[a][0], T[b][1] - T[a][1], T[b][2] - T[a][2]]; raw[i] = (d[0] * R[i][0] + d[1] * R[i][1] + d[2] * R[i][2]) / ds; rawT[i] = ((R[b][0] - R[a][0]) * U[i][0] + (R[b][1] - R[a][1]) * U[i][1] + (R[b][2] - R[a][2]) * U[i][2]) / ds; }
    let hw = 1; for (const lp of loops0) for (const q of lp.pts) hw = Math.max(hw, Math.abs(q[0]));
    hw = Math.max(1, hw * 0.5);
    for (let i = 0, a = 0, b = 0; i < n; i++) { while (S[i] - S[a] > hw) a++; while (b < n - 1 && S[b + 1] - S[i] <= hw) b++; let sum = 0, st = 0; for (let q = a; q <= b; q++) { sum += raw[q]; st += rawT[q]; } kap[i] = sum / (b - a + 1); tor[i] = st / (b - a + 1); }
  }
  loops0.forEach((lp0, L) => {
    const m = lp0.pts.length;
    // running profile length (from loop start) PER SAMPLE, for U (p1_texture: the profile of sample 0 stretched the texture
    // wherever the profile changes along the path: a taper, a deck fill growing under a ramp, a Width prop), anchored at the
    // profile point nearest the centre line so a symmetric taper stays symmetric
    const runOf = (lp) => { const r = [0]; for (let j = 1; j <= m; j++) { const a = lp.pts[j - 1], b = lp.pts[j % m]; r.push(r[j - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } return r; };
    let jc = 0; for (let j = 1; j < m; j++) if (Math.hypot(...lp0.pts[j]) < Math.hypot(...lp0.pts[jc])) jc = j;
    const run0 = runOf(lp0); const runs = all.map((ls) => { const r = runOf(ls[L] || lp0); const off = run0[jc] - r[jc]; return r.map((x) => x + off); });
    // conformal run (see kap above): each profile step scaled by 1 / (1 - kappa * l) at its middle, anchored at the same point
    const conf = all.map((ls, i) => {
      const lp = ls[L] || lp0, r = runs[i], kk = kap[i], tt = tor[i]; if (Math.abs(kk) < 1e-5 && Math.abs(tt) < 1e-5) return r;
      // (a twisting road, corkscrews / rolls: the line at l also climbs round the centre, length factor hypot(1 - kappa * l, tau * l))
      const out = r.slice(); const f = (j) => { const a = lp.pts[j], b = lp.pts[(j + 1) % m]; const lm = (a[0] + b[0]) / 2; return 1 / Math.max(0.15, Math.hypot(1 - kk * lm, tt * lm)); };
      for (let j = jc + 1; j <= m; j++) out[j] = out[j - 1] + (r[j] - r[j - 1]) * f(j - 1);
      for (let j = jc - 1; j >= 0; j--) out[j] = out[j + 1] - (r[j + 1] - r[j]) * f(j);
      return out;
    });
    // the underside's V: length along its own middle (one path for the whole belly, so no shear across it): a deck that curls
    // over (wall to ceiling, loops) has a belly longer / shorter than its centre line
    let jb = -1; for (let j = 0; j < m; j++) { const a = lp0.pts[j], b = lp0.pts[(j + 1) % m]; if (lp0.top[j] || Math.abs(b[1] - a[1]) >= Math.abs(b[0] - a[0])) continue; if (jb < 0 || Math.abs(a[0] + b[0]) < Math.abs(lp0.pts[jb][0] + lp0.pts[(jb + 1) % m][0])) jb = j; }
    const SB = [0]; if (jb >= 0) { let q = null; for (let i = 0; i < n; i++) { const lp = all[i][L] || lp0; const a = lp.pts[jb], b = lp.pts[(jb + 1) % m]; const pa = at(i, a[0], a[1]), pb = at(i, b[0], b[1]); const pm = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2]; if (q) SB[i] = SB[i - 1] + Math.hypot(pm[0] - q[0], pm[1] - q[1], pm[2] - q[2]); q = pm; } }
    for (let j = 0; j < m; j++) {
      const top = !!lp0.top[j]; const tile = top ? topTile : sideTile; const base = vc; let qa = null, qb = null, sa = 0, sb = 0;
      for (let i = 0; i < n; i++) {
        const lp = all[i][L] || lp0; const a = lp.pts[j], b = lp.pts[(j + 1) % m];
        const pa = at(i, a[0], a[1]), pb = at(i, b[0], b[1]);
        pos.push(...pa, ...pb); if (top) topV.push(vc, vc + 1);
        // sides: V along each edge's OWN path (the inside wall of a tight curve is far shorter than the centre line, a ramp's fill
        // foot runs along the ground): no squeeze / stretch; tops keep the centre length (no shear across the road)
        const pm = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2]; // the segment's middle path: one V across it (no shear)
        if (qa) { sa += Math.hypot(pm[0] - qa[0], pm[1] - qa[1], pm[2] - qa[2]); sb = sa; } qa = pm; qb = pm;
        const flatSeg = !top && Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]); // underside of a deck: like a top (no shear across it)
        if (flatSeg) botV.push(vc, vc + 1);
        if (top) { const v = (S[i] * k) / tile; uv.push((conf[i][j] * k) / tile, v, (conf[i][j + 1] * k) / tile, v); }
        else if (flatSeg) { const v = -((jb >= 0 ? SB[i] : S[i]) * k) / vTile - 512; uv.push((runs[i][j] * k) / tile, v, (runs[i][j + 1] * k) / tile, v); } // the deck's underside: conformal like its top
        else uv.push((runs[i][j] * k) / tile, -(sa * k) / vTile - 512, (runs[i][j + 1] * k) / tile, -(sb * k) / vTile - 512);
        vc += 2; // p1_texture: side V far below 0.5 (a lip soil repeats its body; was clamped past 4 m)
      }
      const ix = top ? idxTop : idxSide;
      for (let i = 0; i < n - 1; i++) { const a0 = base + i * 2, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3; ix.push(a0, a1, b0, b0, a1, b1); }
    }
  });
  if (caps && !closedPath) {
    for (const [i, sgn] of [[0, -1], [n - 1, 1]]) {
      const loops = all[i]; const outers = loops.filter((l) => !l.inner), inners = loops.filter((l) => l.inner);
      for (const o of outers) {
        const contour = o.pts.map(([l, y]) => new THREE.Vector2(l, y)); const holes = inners.map((h) => h.pts.map(([l, y]) => new THREE.Vector2(l, y)));
        let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { tris = []; }
        const flat = [...o.pts, ...inners.flatMap((h) => h.pts)]; const base = vc;
        for (const [l, y] of flat) { pos.push(...at(i, l, y)); uv.push((l * k) / sideTile, (y * k) / vTile - 512); vc++; }
        const T = [P[Math.min(n - 1, i + 1)][0] - P[Math.max(0, i - 1)][0], P[Math.min(n - 1, i + 1)][1] - P[Math.max(0, i - 1)][1], P[Math.min(n - 1, i + 1)][2] - P[Math.max(0, i - 1)][2]];
        for (const [a, b, c] of tris) {
          const A = flat[a], B = flat[b], C = flat[c];
          const pa = at(i, A[0], A[1]), pb = at(i, B[0], B[1]), pc = at(i, C[0], C[1]);
          const e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
          const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          const d = nn[0] * T[0] + nn[1] * T[1] + nn[2] * T[2];
          if (d * sgn >= 0) idxSide.push(base + a, base + b, base + c); else idxSide.push(base + a, base + c, base + b);
        }
      }
    }
  }
  // p1_texture: a flat piece (every driving face within ~20 deg of level: curves, hairpins, chicanes) is textured from above
  // in metres: along-the-centre V stretched the outside of a tight curve and squeezed the inside
  let flatTop = idxTop.length > 0;
  for (let t = 0; t < idxTop.length && flatTop; t += 3) {
    const a = idxTop[t] * 3, b = idxTop[t + 1] * 3, c = idxTop[t + 2] * 3;
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz);
    if (l > 1e-12 && Math.abs(ny) / l < 0.94) flatTop = false;
  }
  if (flatTop) {
    for (const v of topV) { uv[v * 2] = (pos[v * 3] * k) / topTile; uv[v * 2 + 1] = (-pos[v * 3 + 2] * k) / topTile; }
    for (const v of botV) { uv[v * 2] = (pos[v * 3] * k) / sideTile; uv[v * 2 + 1] = (pos[v * 3 + 2] * k) / vTile - 512; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex([...idxTop, ...idxSide]);
  geo.addGroup(0, idxTop.length, 0); geo.addGroup(idxTop.length, idxSide.length, 1);
  geo.computeVertexNormals();
  return steepTops(geo, [k, k, k], [
    { start: 0, count: idxTop.length, ut: topTile, vt: topTile, off: 0 },
    { start: idxTop.length, count: idxSide.length, ut: sideTile, vt: vTile, off: -512 },
  ]);
}
export function pathPoints(P, R, U, S, pitch, l = 0, y = 0, { start = 0.5 } = {}) {
  const n = P.length; const L = S[n - 1]; const out = []; if (!(L > 0) || !(pitch > 0)) return out;
  const k = Math.max(1, Math.round(L / pitch)); let j = 0;
  for (let q = 0; q < k + (start === 0 ? 1 : 0); q++) {
    const s = start === 0 ? (L * q) / k : (L * (q + start)) / k; while (j < n - 2 && S[j + 1] < s) j++;
    const t = Math.max(0, Math.min(1, (s - S[j]) / Math.max(1e-9, S[j + 1] - S[j])));
    const lerp = (A) => [A[j][0] + (A[j + 1][0] - A[j][0]) * t, A[j][1] + (A[j + 1][1] - A[j][1]) * t, A[j][2] + (A[j + 1][2] - A[j][2]) * t];
    const c = lerp(P), r = lerp(R), u = lerp(U);
    const pos = [c[0] + r[0] * l + u[0] * y, c[1] + r[1] * l + u[1] * y, c[2] + r[2] * l + u[2] * y];
    out.push({ pos, yaw: Math.atan2(-r[2], r[0]), i: j, up: u, right: r });
  }
  return out;
}
