import { Model, THREE, M, paint, css, tint, rng, clamp, sstep, mix, TAU } from '../worldkit.js';
// An old carved sandstone tile that has cracked right through: a dressed plate with a carved sun on a rough earth core.
// The slab is cut into pieces by jagged lines (cut, layout); neighbours share every point at every depth, so the whole slab is
// closed and each piece is a closed solid by itself. Bigger slabs are floors of such tiles, each about 2 m, with pieces of the same size.
// Everything is painted into one picture per size, laid out in metres: the top as it lies, then a strip for weathered sides, then one for fresh breaks.
const H = 0.5, PLATE = 0.31, STONE = '#f0d9ab', CORE = '#c67a62';
const S = { seed: 16, jag: 0.08, step: 0.36, area: 0.95, chip: 0.15, dent: 0.05, mouth: 0.04, bev: 0.035, gap: 0.042, drop: 0.06, shelf: 0.035, taper: 0.075, rough: 0.075, under: 0.02, sink: 0.014 };
const hash = (x, z, s) => { const v = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const wave = (x, z, s) => (Math.sin(x * 5.1 + s * 1.7) + Math.sin(z * 4.7 + s * 2.9) + Math.sin((x + z) * 3.3 + s)) / 3;
const area = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const cen = (P) => { let x = 0, z = 0, a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], k = p[0] * q[1] - q[0] * p[1]; a += k; x += (p[0] + q[0]) * k; z += (p[1] + q[1]) * k; } return [x / 3 / a, z / 3 / a]; };
function cut(P, R, jag, step, keep, mark, rad) { // best of many jagged cuts
  const c = cen(P), A = area(P), xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), wide = Math.max(...xs) - Math.min(...xs) > Math.max(...zs) - Math.min(...zs); let best = null;
  for (let t = 0; t < 40; t++) {
    const a = (wide ? Math.PI / 2 : 0) + (R() - 0.5) * 1.3, d = [Math.cos(a), Math.sin(a)], o = [c[0] + (R() - 0.5) * 0.8, c[1] + (R() - 0.5) * 0.8], hit = [null, null];
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], ex = q[0] - p[0], ez = q[1] - p[1], den = d[0] * ez - d[1] * ex; if (Math.abs(den) < 1e-6) continue; const no = keep(p) && keep(q); const s = ((p[0] - o[0]) * ez - (p[1] - o[1]) * ex) / den, u = ((p[0] - o[0]) * d[1] - (p[1] - o[1]) * d[0]) / den; if (u < 0 || u > 1) continue; const k = s > 0 ? 1 : 0, L = Math.hypot(ex, ez), m = Math.min(u, 1 - u) * L; if (!hit[k] || Math.abs(s) < Math.abs(hit[k].s)) hit[k] = { s, i, m, no, e: [ex / L, ez / L], at: [p[0] + ex * u, p[1] + ez * u] }; }
    if (!hit[0] || !hit[1] || hit[0].i === hit[1].i || hit[0].m < 0.1 || hit[1].m < 0.1) continue;
    if (hit[0].no || hit[1].no) continue; const [h0, h1] = hit, L = h1.s - h0.s, n = Math.max(2, Math.round(L / step)), mid = [], sg = R() < 0.5 ? 1 : -1; for (let k = 1; k < n; k++) { const f = (k + (R() - 0.5) * 0.4) / n, j = sg * (k % 2 ? 1 : -1) * jag * (0.6 + R() * 0.6); mid.push([mix(h0.at[0], h1.at[0], f) - d[1] * j, mix(h0.at[1], h1.at[1], f) + d[0] * j]); }
    const go = (i0, i1) => { const o = []; for (let i = (i0 + 1) % P.length; ; i = (i + 1) % P.length) { o.push(P[i]); if (i === i1) break; } return o; };
    const S1 = [h1.at, ...go(h1.i, h0.i), h0.at, ...mid], S2 = [h0.at, ...go(h0.i, h1.i), h1.at, ...[...mid].reverse()], a1 = area(S1), a2 = area(S2); if (a1 < A * 0.3 || a2 < A * 0.3) continue;
    const per = (Q) => Q.reduce((s, p, i) => s + Math.hypot(p[0] - Q[(i + 1) % Q.length][0], p[1] - Q[(i + 1) % Q.length][1]), 0), steep = (h, q) => { const x = q[0] - h.at[0], z = q[1] - h.at[1]; return 40 * Math.max(0, 0.75 - Math.abs(x * h.e[1] - z * h.e[0]) / Math.hypot(x, z)); }, sc = steep(h0, mid[0]) + steep(h1, mid[mid.length - 1]) + per(S1) ** 2 / a1 + per(S2) ** 2 / a2 + Math.abs(a1 - a2) / A * 5 + 14 * Math.max(0, 1 - Math.min(...mid.map((p) => Math.hypot(p[0] - mark[0], p[1] - mark[1]))) / rad); // the carved sun stays readable: cracks go round its heart
    if (!best || sc < best.sc) best = { sc, S1, S2 };
  }
  return best && [best.S1, best.S2];
}
function layout(w, d, S) {
  const R = rng(S.seed), out = [], nx = Math.max(1, Math.round(w / 2)), nz = Math.max(1, Math.round(d / 2)), tw = w / nx, td = d / nz, tiles = [], bites = new Map(), key = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
  const rim = (x, z) => Math.abs(Math.abs(x) - w / 2) < 1e-4 || Math.abs(Math.abs(z) - d / 2) < 1e-4;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x0 = -w / 2 + i * tw, z0 = -d / 2 + j * td, C = [[x0, z0], [x0 + tw, z0], [x0 + tw, z0 + td], [x0, z0 + td]], P = []; tiles.push([x0 + tw / 2, z0 + td / 2, tw, td, nx * nz === 1 && w * d < 1.8 ? 'quarter' : (i + j) % 3 === 2 || tw * td < 1.8 ? 'frame' : (i + j) % 3 === 1 || nx * nz === 1 ? 'sun' : 'plain']);
    C.forEach((c, k) => { const n = C[(k + 1) % 4], b = C[(k + 3) % 4], isC = Math.abs(Math.abs(c[0]) - w / 2) < 1e-4 && Math.abs(Math.abs(c[1]) - d / 2) < 1e-4, L = Math.hypot(n[0] - c[0], n[1] - c[1]), e = [(n[0] - c[0]) / L, (n[1] - c[1]) / L];
      if (isC && k === 2) { // a corner has broken off the plate: the core still sticks out below
        const f = 0.5 * Math.min(1, Math.min(w, d) / 1.6), l = Math.hypot(b[0] - c[0], b[1] - c[1]), g = [(b[0] - c[0]) / l, (b[1] - c[1]) / l], at = (p, q) => [c[0] + (g[0] * p + e[0] * q) * f, c[1] + (g[1] * p + e[1] * q) * f], Z = [at(0.4, 0), at(0.3, 0.2), at(0.1, 0.24), at(0, 0.42)];
        Z.forEach((p, q) => { bites.set(key(p), [c, q % 3 ? 0.5 : 0]); }); P.push(...Z);
      } else if (isC && S.chip) { const r = S.chip * (0.35 + R()), q = S.chip * (0.35 + R()), l = Math.hypot(b[0] - c[0], b[1] - c[1]); P.push([c[0] + (b[0] - c[0]) / l * r, c[1] + (b[1] - c[1]) / l * r], [c[0] + e[0] * q, c[1] + e[1] * q]); } else P.push(c);
      if (S.dent && w * d > 2 && rim((c[0] + n[0]) / 2, (c[1] + n[1]) / 2) && L > 1.3) { const s = mix(0.62, L - 0.62, R()), h = 0.13 + R() * 0.06, i = S.dent * (0.7 + R() * 0.5), N = [-e[1], e[0]]; P.push([c[0] + e[0] * (s - h), c[1] + e[1] * (s - h)], [c[0] + e[0] * (s - h * 0.4) + N[0] * i, c[1] + e[1] * (s - h * 0.4) + N[1] * i], [c[0] + e[0] * (s + h * 0.5) + N[0] * i * 0.7, c[1] + e[1] * (s + h * 0.5) + N[1] * i * 0.7], [c[0] + e[0] * (s + h), c[1] + e[1] * (s + h)]); } });
    let L = [P]; const goal = nx * nz > 1 ? 3 - (i + j) % 2 : w * d < 1.8 ? 3 : Math.max(2, Math.round(tw * td / S.area)); for (let g = 0; L.length < goal && g < 40; g++) { L.sort((a, b) => area(b) - area(a)); const q = cut(L[0], R, S.jag, w * d < 1.8 ? 0.24 : S.step, (p) => bites.has(key(p)), w * d < 1.8 ? [x0, z0] : [x0 + tw / 2, z0 + td / 2], Math.min(tw, td) * (w * d < 1.8 ? 0.5 : 0.18)); if (!q) break; L.splice(0, 1, ...q); }
    out.push(...L.map((P) => ({ P, tile: tiles.length - 1 })));
  }
  tiles.filter((t) => t[4] === 'sun').slice(Math.max(1, Math.floor(nx * nz / 3))).forEach((t) => { t[4] = 'frame'; }); // at most one carved sun in three tiles
  const all = out.flatMap((o) => o.P);
  for (const o of out) { const Q = []; o.P.forEach((p, i) => { const q = o.P[(i + 1) % o.P.length], ex = q[0] - p[0], ez = q[1] - p[1], L = Math.hypot(ex, ez), on = []; Q.push(p); for (const v of all) { const t = ((v[0] - p[0]) * ex + (v[1] - p[1]) * ez) / L, h = Math.abs((v[0] - p[0]) * ez - (v[1] - p[1]) * ex) / L; if (h < 1e-5 && t > 1e-4 && t < L - 1e-4 && !on.some((z) => Math.abs(z[0] - t) < 1e-4)) on.push([t, v]); } on.sort((a, b) => a[0] - b[0]); Q.push(...on.map((z) => z[1])); }); o.P = Q; }
  // edges: which run is open air
  const E = new Set(); for (const o of out) o.P.forEach((p, i) => E.add(key(p) + '|' + key(o.P[(i + 1) % o.P.length])));
  const notch = new Map(); // where a crack comes out at the rim: both neighbours use this one record, so its kink and taper fit exactly
  for (const o of out) { const n = o.P.length, open = o.P.map((p, i) => !E.has(key(o.P[(i + 1) % n]) + '|' + key(p))), Q = [], U = []; o.P.forEach((p, i) => { const a = open[(i + n - 1) % n], b = open[i];
      if (a === b) { Q.push(p); U.push(b); return; } const q = o.P[(i + (b ? 1 : n - 1)) % n], r = o.P[(i + (b ? n - 1 : 1)) % n], to = (z, m) => { const L = Math.hypot(z[0] - p[0], z[1] - p[1]), k = Math.min(m, L * 0.45) / L; return [mix(p[0], z[0], k), mix(p[1], z[1], k)]; };
      const oa = to(q, S.mouth), cr = to(r, S.mouth * 1.2); const L = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (q[0] - p[0]) / L, z = (q[1] - p[1]) / L, up = Math.abs(x) > Math.abs(z) ? x > 0 : z > 0, id = key(p); let N = notch.get(id); if (!N) notch.set(id, N = { p, e: up ? [x, z] : [-x, -z], room: [9, 9] }); N.room[up ? 1 : 0] = L; oa.notch = cr.notch = N; if (b) { Q.push(cr, oa); U.push(2, true); } else { Q.push(oa, cr); U.push(2, false); } });
    o.P = Q; o.open = U.map((u, i) => (u === true && bites.has(key(Q[i])) && bites.has(key(Q[(i + 1) % Q.length])) ? 3 : u)); o.bite = Q.map((p) => bites.get(key(p))); o.c = cen(Q); o.area = area(Q); }
  // the crack leans through the plate, jumps sideways along the joint, then thins out in the core; about one in three ends at the joint
  const rank = (N) => hash(N.p[0], N.p[1], 3), all2 = [...notch.values()].sort((a, b) => rank(a) - rank(b)), stops = Math.max(1, Math.round(all2.length * 0.34));
  all2.forEach((N, i) => { const s = N.room[1] > N.room[0] ? 1 : -1, m = Math.min(1, Math.max(0, Math.min(...N.room) - 0.06) / 0.12), h = 0.8 + 0.4 * hash(N.p[0], N.p[1], 4); N.off = [0, -0.035 * s * m * h, 0.085 * s * m * h, 0.03 * s * m * h]; N.wide = i < stops ? [1, 0.4, 0, 0] : [1, 0.8, 0.62, 0.12]; });
  return { list: out, tiles };
}
// fill an outline with triangles, plumpest first, using every point of it (a skipped point would leave a slit)
function ears(P) {
  const X = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), D = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; let done = null;
  for (let t = 0; t < 24; t++) { // a greedy choice can paint itself into a corner; then try again in another order
    const I = P.map((_, i) => i), out = []; let forced = 0;
    while (I.length > 3) { const m = I.length; let best = 0, bq = -1e9; for (let i = 0; i < m; i++) { const ia = I[(i + m - 1) % m], ib = I[i], ic = I[(i + 1) % m], a = P[ia], b = P[ib], c = P[ic], x = X(a, b, c); let q = x / (D(a, b) + D(b, c) + D(a, c)) + t * 0.06 * hash(ib, ia + ic, t); if (x > 1e-7) for (const k of I) if (k !== ia && k !== ib && k !== ic && X(a, b, P[k]) > -1e-7 && X(b, c, P[k]) > -1e-7 && X(c, a, P[k]) > -1e-7) { q -= 10; break; } if (x <= 1e-7) q -= 20; if (q > bq) { bq = q; best = i; } }
      if (bq < -5) forced++; out.push([I[(best + m - 1) % m], I[best], I[(best + 1) % m]]); I.splice(best, 1); }
    if (X(P[I[0]], P[I[1]], P[I[2]]) < 1e-7) forced++; out.push(I); if (!done || forced < done.forced) done = { forced, out }; if (!forced) break;
  }
  return Object.assign(done.out.map((t) => t.reverse()), { forced: done.forced }); // facing up
}
// the outline moved inwards by amt(i, p); short edges pull back until none of them turns round
function inset(P, amt) {
  const n = P.length, A = P.map((p, i) => amt(i, p)), run = () => P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(b[0] - p[0], b[1] - p[1]), n1 = [(a[1] - p[1]) / l1, (p[0] - a[0]) / l1], n2 = [(p[1] - b[1]) / l2, (b[0] - p[0]) / l2]; let x = n1[0] + n2[0], z = n1[1] + n2[1]; const l = Math.hypot(x, z) || 1; x /= l; z /= l; const m = A[i] / Math.max(0.55, x * n1[0] + z * n1[1]); return [p[0] + x * m, p[1] + z * m]; });
  let T = run(); for (let t = 0, bad = true; bad && t < 8; t++) { bad = false; for (let i = 0; i < n; i++) { const q = (i + 1) % n, x = P[q][0] - P[i][0], z = P[q][1] - P[i][1]; if ((T[q][0] - T[i][0]) * x + (T[q][1] - T[i][1]) * z < 0.2 * (x * x + z * z)) { A[i] *= 0.7; A[q] *= 0.7; bad = true; } } if (bad) T = run(); }
  return T;
}
const sizeOf = (o = {}) => { const s = o.size || [2, H, 2], r = (x) => Math.max(0.8, Math.round(x * 20) / 20); return [r(s[0]), r(s[2])]; };

// ---- paint
const LOOSE = 1.25; // metres of picture below the top: two side strips
function trace(g, P, ox, oz) { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0] + ox, p[1] + oz) : g.moveTo(p[0] + ox, p[1] + oz))); g.closePath(); }
// a chiselled groove: shadow in the cut, sunlight on the far lip
function groove(g, path, wide, dark, light) { g.lineJoin = 'round'; g.save(); g.translate(0.016, -0.016); g.lineWidth = wide; g.strokeStyle = light; path(); g.stroke(); g.restore(); g.lineWidth = wide; g.strokeStyle = dark; path(); g.stroke(); }
function paintSlab(g, w, d, W, list, tiles, stone, core) {
  const ox = w / 2, oz = d / 2, cut = css(tint(core, -0.1, 0, 0.012), 0.75), lit = css(tint(stone, 0.14, 0.05, 0.01), 0.95), tones = [0, -0.035, 0.03, -0.055, 0.015];
  g.fillStyle = css(tint(stone, -0.04)); g.fillRect(0, 0, W, d + LOOSE);
  list.forEach((o, i) => {
    const [tx, tz, tw, td, art] = tiles[o.tile], X = tx + ox, Z = tz + oz, s = Math.min(tw, td), sm = clamp(s / 1.5, 0.6, 1), b = 0.17 * sm, r = s * 0.33, base = tint(stone, tones[i % 5], 0, i % 5 === 3 ? -0.012 : 0);
    g.save(); trace(g, o.P, ox, oz); g.fillStyle = css(base); g.fill(); g.clip();
    g.save(); g.translate(X, Z); g.rotate([0.022, -0.016, 0.012, -0.024, 0.006][i % 5]); // each piece has settled a little askew, so the carving no longer lines up
    if (art === 'sun') {
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = css(tint(core, 0.07, 0, 0.018), 0.62); g.fill();
    const sun = () => { g.beginPath(); g.arc(0, 0, r * 0.4, 0, TAU); for (let k = 0; k < 8; k++) { const a = (k + 0.5) * TAU / 8, q = (t, l) => [Math.cos(a + t) * r * l, Math.sin(a + t) * r * l]; g.moveTo(...q(-0.27, 0.54)); g.lineTo(...q(0, 0.88)); g.lineTo(...q(0.27, 0.54)); g.closePath(); } };
    g.lineJoin = 'round'; g.lineWidth = 0.03; g.save(); g.translate(-0.026, 0.026); sun(); g.fillStyle = g.strokeStyle = cut; g.fill(); g.restore(); sun(); g.fillStyle = g.strokeStyle = css(tint(base, 0.08)); g.fill(); g.stroke(); // the sun stands up from the sunk disc
    groove(g, () => { g.beginPath(); g.arc(0, 0, r, 0, TAU); }, 0.055 * sm, cut, lit);
    }
    if (art === 'quarter') { // the smallest is a corner of a bigger carving: a quarter of the sun, cut off by its edges
      const q = s * 0.52, at = (a, l) => [-tw / 2 + Math.cos(a) * q * l, -td / 2 + Math.sin(a) * q * l], pie = () => { g.beginPath(); g.arc(-tw / 2, -td / 2, q, 0, TAU); }, sun = () => { g.beginPath(); g.arc(-tw / 2, -td / 2, q * 0.4, 0, TAU); for (let k = 0; k < 3; k++) { const a = (k + 0.5) * TAU / 12; g.moveTo(...at(a - 0.2, 0.54)); g.lineTo(...at(a, 0.86)); g.lineTo(...at(a + 0.2, 0.54)); g.closePath(); } };
      pie(); g.fillStyle = css(tint(core, 0.07, 0, 0.018), 0.62); g.fill(); g.save(); g.translate(0.022, 0.022); sun(); g.fillStyle = cut; g.fill(); g.restore(); sun(); g.fillStyle = css(tint(base, 0.06)); g.fill(); groove(g, pie, 0.045, cut, lit);
    } else if (art !== 'plain') groove(g, () => { g.beginPath(); g.rect(-tw / 2 + b, -td / 2 + b, tw - 2 * b, td - 2 * b); }, 0.055 * sm, cut, lit);
    g.restore();
    // one flat tone per piece with a crisp sunlit edge; where a corner broke off, the carving stops in clean new stone
    const n = o.P.length, along = (kind, wd, c, a) => { g.strokeStyle = css(c, a); g.lineWidth = wd; g.beginPath(); for (let k = 0; k < n; k++) if (o.open[k] === kind) { const p = o.P[k], q = o.P[(k + 1) % n]; g.moveTo(p[0] + ox, p[1] + oz); g.lineTo(q[0] + ox, q[1] + oz); } g.stroke(); };
    g.lineCap = 'round'; along(3, 0.17, tint(base, 0.03), 1); along(false, 0.12, tint(stone, 0.09), 1); along(true, 0.1, tint(stone, 0.09), 1);
    g.restore();
  });
  // weathered side, then fresh break: bands of stone and earth, plain, since the facets carry the form
  const strip = (y, cols) => { const q = g.createLinearGradient(0, y, 0, y + H); cols.forEach(([t, c]) => q.addColorStop(t, css(c))); g.fillStyle = q; g.fillRect(0, y - 0.05, W, H + 0.1); };
  strip(d + 0.05, [[0, tint(stone, 0.06)], [0.43, tint(stone, -0.07, -0.02, -0.015)], [0.45, tint(core, 0.03)], [0.7, tint(core, 0)], [1, tint(core, -0.09, 0, -0.02)]]);
  strip(d + 0.65, [[0, tint(stone, 0.02)], [0.16, tint(stone, -0.04)], [0.2, tint(core, 0.06, 0.04, 0.012)], [1, tint(core, -0.06)]]);
}

// ---- solid
const LIP = 0xffffff, EDGE = 0xf4dcc4, STAIN = 0xd89a78, DARK = 0x4c2238, SHELF = 0x9a5f68, CORE_LO = 0xf2c6b4, SIDE_LO = 0xe6c0a4;
function solid(s) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3)); g.computeVertexNormals(); return g; }
// ties the one mesh to this model's own chunk nodes; a cloned model ties itself again the first time it is posed
function rig(g) { const sk = g.getObjectByName('pieces'), b = []; each(g, (n) => b.push(n)); if (sk.skeleton?.bones[0] !== b[0]) sk.bind(new THREE.Skeleton(b, b.map((n) => new THREE.Matrix4().makeTranslation(...n.userData.home.map((x) => -x)))), new THREE.Matrix4()); return sk; }
function build(opts = {}) {
  const [w, d] = sizeOf(opts), { list, tiles } = layout(w, d, { ...S, seed: opts.seed || (w * d < 1.8 ? 2 : S.seed) }), m = new Model(), stone = opts.palette?.stone || STONE, core = opts.palette?.core || CORE, W = Math.max(w, d), th = d + LOOSE, ppm = Math.min(192, 1024 / Math.max(W, th)), R = rng(S.seed + 9), C = (h) => new THREE.Color(h);
  const tex = paint(`crumble5:${w}:${d}:${stone}:${core}:${opts.seed}`, Math.ceil(W * ppm), Math.ceil(th * ppm), 0, (g, cw, ch) => { g.scale(cw / W, ch / th); paintSlab(g, w, d, W, list, tiles, stone, core); }, { repeat: false }), mat = M(0xffffff, { tex, glow: 0.09 });
  // where a point of the outline sits deeper down: the plate overhangs a rough core that narrows below. One field for all pieces, so they always fit.
  const down = (x, z, lv, bite) => { if (bite && lv) { const k = bite[1] * (lv === 2 ? 0.4 : 1); if (k) return [mix(x, bite[0][0], k), mix(z, bite[0][1], k)]; } const T = lv === 2 ? S.taper : lv ? S.shelf : 0, near = (h) => Math.max(0, 1 - h / 0.65), fx = near(w / 2 - Math.abs(x)) * Math.min(1, w / 1.6), fz = near(d / 2 - Math.abs(z)) * Math.min(1, d / 1.6), r = (s) => 0.72 + 0.55 * hash(Math.round(x * 50), Math.round(z * 50), s), j = S.rough * [0, 0.6, 1][lv]; return [x - Math.sign(x) * fx * T * r(1) + wave(x, z, 1 + lv) * j * (1 - fx), z - Math.sign(z) * fz * T * r(2) + wave(z, x, 5 + lv) * j * (1 - fz)]; };
  const floor = (x, z) => { const h = (s) => hash(Math.round(x * 40), Math.round(z * 40), s); return clamp(S.under * (1 - sstep(0, 0.6, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)))) * (0.5 + 0.8 * h(3)) + 0.035 * h(4) + 0.045, 0.04, 0.12); };
  const foot = (p) => (p.notch ? p.notch.p : p), lay = (p, l, bite) => { const N = p.notch; if (!N) return down(p[0], p[1], l - 1, bite); const q = down(N.p[0], N.p[1], l - 1); return [0, 1].map((i) => q[i] + N.e[i] * N.off[l] + (p[i] - N.p[i]) * N.wide[l]); };
  const white = C(0xffffff), lip = C(LIP), edge = C(EDGE), stain = C(STAIN), dark = C(DARK), shelf = C(SHELF), lo = C(CORE_LO), sideLo = C(SIDE_LO), deep = C(0xf2cdbc), whole = m.node('whole'), loose = { pos: [], uv: [], col: [], id: [] };
  list.forEach((o, i) => {
    const { P, open, c } = o, n = P.length, home = [c[0], H / 2, c[1]], node = m.node('chunk' + i, home), sets = [{ pos: [], uv: [], col: [] }, { pos: [], uv: [], col: [] }]; let hid = 0; // 0 what the whole slab shows, 1 the walls inside its cracks
    node.userData.home = home; node.userData.rnd = [R(), R(), R(), R()];
    const v = (p, u, t, k) => { const s = sets[hid]; s.pos.push(...p); s.uv.push(u / W, 1 - t / th); s.col.push(k.r, k.g, k.b); };
    const lipAt = (i, p) => (open[i] === true || open[(i + n - 1) % n] === true || open[i] === 3 ? S.bev * (0.7 + 0.9 * hash(p[0], p[1], 6)) : S.gap * (0.8 + 0.5 * hash(p[0], p[1], 7))), sink = S.sink * R();
    let T, face; for (let q = 1; q > 0.1; q *= 0.7) { T = inset(P, (i, p) => q * lipAt(i, p)); face = ears(T); if (!face.forced) break; } // a very sharp piece gets a slimmer lip
    const top = T.map((p) => [p[0], H - sink, p[1]]), r1 = P.map((p) => [p[0], H - S.drop * (0.75 + 0.5 * hash(...foot(p), 8)), p[1]]), r2 = P.map((p) => { const q = lay(p, 1); return [q[0], PLATE + 0.03 * wave(...foot(p), 9), q[1]]; }), r3 = P.map((p, k) => { const q = lay(p, 2, o.bite[k]); return [q[0], r2[k][1] - 0.045, q[1]]; }), r4 = P.map((p, k) => { const q = lay(p, 3, o.bite[k]); return [q[0], Math.max(o.bite[k] ? 0.12 : 0, floor(...foot(p))), q[1]]; });
    const tri = (Q, ix) => ears(Q.map((p) => [p[0], p[ix]])), flat = (p) => [p[0] + w / 2, p[2] + d / 2];
    for (const f of face) for (const k of f) v(top[k], ...flat(top[k]), white);
    // underside: each piece ends in its own rough lump, with the cracks running between them
    const mid = cen(r4.map((p) => [p[0], p[2]])), r5 = r4.map((p) => [mix(p[0], mid[0], 0.07), Math.max(0, p[1] - 0.05 - 0.05 * hash(p[0], p[2], 13)), mix(p[2], mid[1], 0.07)]), under = (p) => [clamp(p[0] + w / 2, 0.02, w - 0.02), d + 0.95 + 0.17 * Math.sin(p[2] * 3)];
    for (const f of tri(r5, 2)) { const t = 0.78 + 0.34 * hash(r5[f[0]][0], r5[f[1]][2], 14); for (const k of [f[0], f[2], f[1]]) v(r5[k], ...under(r5[k]), lo.clone().multiplyScalar(t)); }
    const quad = (a, b, k, q, f, ca, cb, ea = ca, eb = cb) => { for (const [p, e, z] of [[b[k], 0, cb], [a[q], 1, ea], [b[q], 1, eb], [b[k], 0, cb], [a[k], 0, ca], [a[q], 1, ea]]) v(p, ...f(p, e), z); };
    // the broken core is split into a few large planes: one or two blunt points stand out from each stretch, no further than the plate
    const facets = (a, b, k, q, f) => { const A = P[k], B = P[q], L = Math.hypot(B[0] - A[0], B[1] - A[1]), N = [(B[1] - A[1]) / L, (A[0] - B[0]) / L], hs = (s) => hash(A[0] + B[0], A[1] + B[1], s);
      const pt = (e, h) => { const x = [0, 1, 2].map((i) => mix(mix(b[k][i], a[k][i], h), mix(b[q][i], a[q][i], h), e)), D = (A[0] - x[0]) * N[0] + (A[1] - x[2]) * N[1] - 0.012; return { p: [x[0] + N[0] * D, x[1], x[2] + N[1] * D], e }; };
      const a0 = { p: a[k], e: 0 }, a1 = { p: a[q], e: 1 }, b0 = { p: b[k], e: 0 }, b1 = { p: b[q], e: 1 }, uv = (z) => { const u = f(z.p, 0), u1 = f(z.p, 1); return [mix(u[0], u1[0], z.e), u[1]]; };
      if (L < 0.44) return quad(a, b, k, q, f, white, lo); const m1 = pt(L > 0.95 ? 0.2 + 0.16 * hs(1) : (hs(1) < 0.5 ? 0.2 : 0.62) + 0.18 * hs(4), 0.3 + 0.45 * hs(2)), m2 = pt(0.62 + 0.18 * hs(3), 0.75 - 0.45 * hs(2));
      (L > 0.95 ? [[b0, a0, m1], [a0, a1, m1], [a1, m2, m1], [a1, b1, m2], [b1, b0, m2], [b0, m1, m2]] : [[b0, a0, m1], [a0, a1, m1], [a1, b1, m1], [b1, b0, m1]]).forEach((t, i) => { const [x, y, z] = t.map((c) => c.p), U = [0, 1, 2].map((j) => y[j] - x[j]), V = [0, 1, 2].map((j) => z[j] - x[j]), nn = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], nl = Math.hypot(...nn) || 1, up = nn[1] / nl, turn = (nn[0] * (B[0] - A[0]) + nn[2] * (B[1] - A[1])) / nl / L, c = clamp(1 + up * 0.5 + turn * 0.7 + 0.05 * (hs(5 + i) - 0.5), 0.72, 1.24), kk = new THREE.Color(c, c * mix(0.95, 1, clamp((c - 0.72) * 3)), c * mix(1.02, 0.98, clamp((c - 0.72) * 3))); for (const c3 of t) v(c3.p, ...uv(c3), kk); }); };
    for (let k = 0; k < n; k++) {
      const q = (k + 1) % n, fresh = open[k] === 3, out = open[k] === true, notch = open[k] === 2, ax = Math.abs(P[q][0] - P[k][0]) > Math.abs(P[q][1] - P[k][1]) ? 0 : 1, half = (ax ? d : w) / 2, y0 = d + (out ? 0.05 : 0.65), side = (p, e) => [clamp((e ? P[q] : P[k])[ax] + half, 0.01, W - 0.01), y0 + clamp(H - p[1], 0.01, 0.49)];
      quad(top, r1, k, q, flat, out || fresh ? lip : stain, out || fresh ? edge : dark);
      if (open[k] === false) { // inside a crack: only seen once the pieces part. Dark at the mouth, where it meets the notch
        hid = 1; const a = open[(k + n - 1) % n] === 2, b = open[q] === 2, A = (c) => (a ? dark : c), B = (c) => (b ? dark : c);
        quad(r1, r2, k, q, side, dark, A(white), dark, B(white)); quad(r2, r3, k, q, side, A(shelf), A(shelf), B(shelf), B(shelf)); quad(r3, r4, k, q, side, A(white), A(deep), B(white), B(deep)); hid = 0;
      } else { quad(r1, r2, k, q, side, notch ? dark : white, notch ? dark : out ? sideLo : white); quad(r2, r3, k, q, side, notch ? dark : fresh ? white : shelf, notch ? dark : fresh ? white : shelf); if (out) facets(r3, r4, k, q, side); else quad(r3, r4, k, q, side, notch ? dark : white, notch ? dark : lo); }
      quad(r4, r5, k, q, under, out || fresh ? lo : dark, lo);
    }
    m.add(solid(sets[0]), mat, { in: whole, ao: false }); // the whole slab keeps the very same numbers along shared edges: no pinholes
    for (const t of sets) { for (const k of ['pos', 'uv', 'col']) for (const x of t[k]) loose[k].push(x); for (let k = 0; k < t.pos.length / 3; k++) loose.id.push(i, 0, 0, 0); }
  });
  // a few loose stones that trickle from the underside
  const crumbs = m.node('crumbs', [0, 0.12, 0]); crumbs.visible = false;
  for (const [x, y, z, s, a] of [[-0.3, 0, 0.2, 0.128, 1], [0.24, -0.16, 0.34, 0.09, 2], [0.12, 0.07, -0.26, 0.112, 4]]) { const g = new THREE.DodecahedronGeometry(s, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.3 + u.getX(i) * 0.06, 1 - (d + 0.1 + 0.05 * u.getY(i)) / th); m.add(g, mat, { in: crumbs, p: [x * Math.min(1, w / 2), y, z * Math.min(1, d / 2)], r: [a, a * 2, 0], shade: 1.45, ao: false }); }
  const g = m.done({ ao: 0 });
  // all the separate pieces are one mesh in one draw call; each vertex follows its own chunk node
  const lg = solid(loose), nv = loose.id.length / 4; lg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(loose.id, 4)); lg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: nv * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4)); lg.userData.worldUV = true;
  const sk = new THREE.SkinnedMesh(lg, mat); sk.name = 'pieces'; sk.castShadow = sk.receiveShadow = true; sk.frustumCulled = false; sk.visible = false; g.add(sk); rig(g); if (opts.state === 'cracking') { poseShake(g, 0.9, 0.3); trickle(g, 0); } return g;
}

// ---- movement. The game calls one of these each step; nothing here keeps a clock.
const each = (g, fn) => { for (let i = 0, n; (n = g.getObjectByName('chunk' + i)); i++) fn(n, n.userData.home, n.userData.rnd, i); };
const apart = (g, on) => { g.getObjectByName('whole').visible = !on; rig(g).visible = on; each(g, (n) => n.scale.setScalar(1)); };
function trickle(g, s) { const c = g.getObjectByName('crumbs'), on = s > 0 && s < 0.42; c.visible = on; if (on) { c.position.y = 0.12 - 8 * s * s; c.scale.setScalar((0.6 + s) * (1 - sstep(0.28, 0.42, s))); c.rotation.y = s * 2; } }
// at rest: one solid slab, one draw call. Now and then a few crumbs trickle down.
function poseIdle(g, t = 0) { apart(g, false); trickle(g, (((t % 2.4) + 2.4) % 2.4) - 1.1); }
// the lean each piece has when the shaking is at its worst; the fall starts from here
function lean(n, h, r, i, k, w) { const a = Math.atan2(h[2], h[0]), q = 0.07 * k; n.position.set(h[0] * (1 + q) , h[1] - (0.015 + 0.05 * r[0]) * k, h[2] * (1 + q)); n.rotation.set((r[1] - 0.5) * 0.09 * k + Math.sin(a) * 0.05 * k, (r[2] - 0.5) * 0.07 * k, (r[3] - 0.5) * 0.09 * k - Math.cos(a) * 0.05 * k); }
// k 0..1 through the warning; t is running time in seconds
function poseShake(g, k, t) {
  apart(g, true); const o = mix(0.45 * Math.min(1, k * 10), 1, k * k), thump = -0.075 * Math.sin(Math.min(1, k * 5) * Math.PI), j = 0.75 + 0.25 * k; // the first jolt already opens the cracks by a pixel or two on a small screen
  each(g, (n, h, r, i) => { lean(n, h, r, i, Math.min(1, o)); const a = t * 58 + i * 2.1; n.position.y += thump + Math.sin(a) * 0.026 * j; n.position.x += Math.sin(a * 0.83 + 1) * 0.02 * j; n.position.z += Math.cos(a * 0.91) * 0.02 * j; n.rotation.x += Math.sin(a * 0.77) * 0.018 * j; n.rotation.z += Math.cos(a * 0.7) * 0.018 * j; });
  trickle(g, k * 0.42);
}
// s seconds since it broke. at = [x, z] where Pip stood: the pieces under him go first
function poseFall(g, s, at = [0, 0]) {
  apart(g, true); trickle(g, 0);
  each(g, (n, h, r, i) => { lean(n, h, r, i, 1); const u = Math.max(0, s - Math.min(0.5, Math.hypot(h[0] - at[0], h[2] - at[1]) * 0.05) - r[0] * 0.13), a = Math.atan2(h[2], h[0]), way = i % 2 ? 1 : -1;
    n.position.x += Math.cos(a) * u * (0.35 + r[1] * 0.5); n.position.z += Math.sin(a) * u * (0.35 + r[2] * 0.5); n.position.y += (r[3] < 0.4 ? 0.9 : 0) * u - 13 * u * u;
    n.rotation.x += (Math.sin(a) * 2.4 + way * r[1] * 2) * u; n.rotation.y += way * (0.6 + r[2] * 1.6) * u; n.rotation.z += (-Math.cos(a) * 2.4 + way * r[3] * 2) * u; n.scale.setScalar(Math.max(1e-4, 1 - sstep(0.85, 1.1, u))); });
}
const poseGone = (g) => { apart(g, false); g.getObjectByName('whole').visible = false; trickle(g, 0); };
// k 0..1: pieces rise from below, each straight under its own place so that it never covers a seated one, click home, and the slab settles with one small bounce
function poseRegrow(g, k) {
  apart(g, true); trickle(g, 0); let N = 0; each(g, () => N++); const hop = k > 0.82 ? Math.sin((k - 0.82) / 0.18 * Math.PI) * 0.045 : 0;
  each(g, (n, h, r, i) => { const s0 = (N > 1 ? i / (N - 1) : 0) * 0.34, u = clamp((k - s0) / 0.46), e = 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2, f = 1 - e, far = Math.max(0, f), a = Math.atan2(h[2], h[0]) + far * far * 0.35, l = Math.hypot(h[0], h[2]) + far * 0.22, way = i % 2 ? 1 : -1; // e passes 1 a little: it overshoots, then sits
    n.position.set(Math.cos(a) * l, h[1] - f * 1.7 + hop, Math.sin(a) * l); n.rotation.set(far * f * way * 1.1, far * f * way * 1.3, far * f * (r[1] - 0.5) * 2.4); n.scale.setScalar(clamp(u * 3, 1e-4)); });
  if (k >= 1) poseIdle(g, 0);
}
const TIMES = { shake: 0.6, gone: 3, regrow: 0.6 }, LOOP = [1.9, 0.6, 3, 0.6, 0.9];
function animate(g, t, opts = {}) {
  if (opts.state === 'cracking') { poseShake(g, 0.9, t); return trickle(g, 0); }
  let u = ((t % 7) + 7) % 7; if (u < LOOP[0]) return poseIdle(g, u); if ((u -= LOOP[0]) < LOOP[1]) return poseShake(g, u / LOOP[1], u); if ((u -= LOOP[1]) < LOOP[2]) return u < 1.8 ? poseFall(g, u) : poseGone(g); if ((u -= LOOP[2]) < LOOP[3]) return poseRegrow(g, u / LOOP[3]); poseIdle(g, 0);
}
export default {
  id: 'crumble_platform', label: 'Crumble Block', family: 'Contraptions', size: [2, H, 2], build, animate,
  poseIdle, poseShake, poseFall, poseGone, poseRegrow, times: TIMES,
  palette: [{ key: 'stone', label: 'Stone', design: STONE }, { key: 'core', label: 'Broken core', design: CORE }], // painted: build() reads opts.palette = { stone, core } and works out every shade
  variants: [{ label: 'Whole', opts: {} }, { label: 'About to fall', opts: { state: 'cracking' } }, { label: 'Small', opts: { size: [1, H, 1] } }, { label: 'Long', opts: { size: [6, H, 1.6] } }, { label: 'Big', opts: { size: [5, H, 4] } }],
  hitbox: (opts = {}) => { const [w, d] = sizeOf(opts); return [{ type: 'box', size: [w, H, d], note: 'solid until it breaks, gone until it is whole again' }]; },
  notes: 'An old carved sandstone tile that has cracked right through, with rough dusty red stone under its pale top. The sand colours in four or more tones, the dark cracks and the pieces that each shake and tumble by themselves come from Build 42. A bigger one is a floor of such tiles with the sun on one in three at most, and the smallest carries a quarter of it.',
};
