import { THREE, Model, V3, TAU, M, paint, tint, css, mix, clamp, rng } from '../worldkit.js';
import * as H from './_h_metal.js';
import { addFlame, flicker } from './_h_flame.js';
// Temple fire bowl. An eight-sided iron casting: stepped foot, slim stem, a deep bowl with four arched windows. Four brass straps are
// riveted round the bowl, grow out of the collar under it and stand up past the rim as prongs. Loose coals lie on a bed of embers.
// Everything the fire lights (coals, bed, inside of the bowl, window openings) is one mesh under `coals`: swap its material and the
// whole brazier is lit or out. See setLit().
const IRON = '#3e4669', BRASS = '#ffc23a';
const C8 = Math.cos(Math.PI / 8), S8 = Math.sin(Math.PI / 8); // corner radius -> middle and half width of a side

// ------------------------------------------------------------ painted iron: 256 px, two of the eight sides across, one band per part
const ROW = { edge: [0, 8], riser: [8, 40], tread: [40, 68], under: [68, 138], stem: [138, 180], wall: [180, 232], rim: [232, 256] };
const vAt = (row, k) => 1 - mix(ROW[row][1] - 0.7, ROW[row][0] + 0.7, k) / 256; // k = 0 the lower / inner edge of the band, 1 the upper / outer
function paintIron(base) {
  const light = (a) => css(tint(base, 0.2, -0.06, -0.035), a), dark = (a) => css(tint(base, -0.2, 0.1, 0.05), a), glint = (a) => css(tint(base, 0.4, -0.05, -0.05), a);
  return (g) => {
    const R = rng(4); g.fillStyle = css(base); g.fillRect(0, 0, 256, 256);
    const fade = (y0, y1, stops) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, y0, 256, y1 - y0); };
    const band = (name, fn) => { const [a, b] = ROW[name]; g.save(); g.beginPath(); g.rect(0, a, 256, b - a); g.clip(); fn(a, b, b - a); g.restore(); };
    // a broad brush dab: soft lens
    const dab = (x, y, l, w, a, c) => { g.save(); g.translate(x, y); g.rotate(a); for (const k of [1, 0.66]) { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, l / 2 * k, w / 2 * k, 0, 0, TAU); g.fill(); } g.restore(); };
    // worn light where two sides meet
    const corners = (a, b, w, k) => { for (const x of [0, 128, 256]) { const q = g.createLinearGradient(x - w, 0, x + w, 0); q.addColorStop(0, light(0)); q.addColorStop(0.42, light(0.5 * k)); q.addColorStop(0.5, glint(0.75 * k)); q.addColorStop(0.58, light(0.5 * k)); q.addColorStop(1, light(0)); g.fillStyle = q; g.fillRect(x - w, a, w * 2, b - a); } };
    band('edge', (a, b) => { fade(a, b, [[0, glint(0.9)], [1, light(1)]]); for (let i = 0; i < 9; i++) dab(R() * 256, a + 4, 26, 6, 0, light(0.7)); });
    band('riser', (a, b, h) => { fade(a, b, [[0, light(0.55)], [0.4, light(0.05)], [1, dark(0.6)]]); for (let i = 0; i < 12; i++) dab(R() * 256, a + R() * h, 60, 7, 0.04, i % 2 ? light(0.14) : dark(0.12)); corners(a, b, 8, 0.6); });
    band('tread', (a, b, h) => { fade(a, b, [[0, light(0.3)], [0.4, dark(0.05)], [1, dark(0.9)]]); for (let i = 0; i < 8; i++) dab(R() * 256, a + R() * h * 0.6, 50, 6, 0, light(0.15)); corners(a, b, 6, 0.6); });
    // hammered: rows of big overlapping blows, each a lit upper lip over a shaded hollow
    band('under', (a, b, h) => { fade(a, b, [[0, light(0.1)], [0.5, dark(0.1)], [1, dark(0.6)]]);
      for (let r = 0; r < 4; r++) for (let i = -1; i < 7; i++) { const x = (i + (r % 2) / 2 + (R() - 0.5) * 0.2) * 128 / 3, y = a + (r + 0.5) * h / 4 + (R() - 0.5) * 4, w = 34 + R() * 8; for (const X of [x, x + 256]) { dab(X, y + 2, w, 17, 0, dark(0.22)); dab(X, y - 4, w * 0.8, 8, 0, light(0.3)); } }
      fade(a, a + 6, [[0, dark(0.7)], [1, dark(0)]]); corners(a, b, 9, 0.9); });
    band('stem', (a, b) => { fade(a, b, [[0, dark(0.6)], [0.3, light(0.12)], [0.7, light(0.1)], [1, dark(0.3)]]); for (let i = 0; i < 7; i++) dab(R() * 256, (a + b) / 2, 34, 9, Math.PI / 2, light(0.12)); corners(a, b, 16, 0.6); });
    band('wall', (a, b, h) => { fade(a, b, [[0, dark(0.6)], [0.25, dark(0.1)], [0.7, light(0.1)], [1, light(0.35)]]); for (let i = 0; i < 12; i++) dab(R() * 256, a + R() * h, 46, 9, 0.1, i % 2 ? light(0.13) : dark(0.13)); corners(a, b, 9, 0.8); });
    band('rim', (a, b, h) => { fade(a, b, [[0, light(0.6)], [0.5, light(0.25)], [1, dark(0.35)]]); for (let i = 0; i < 9; i++) dab(R() * 256, a + R() * h, 54, 6, 0, light(0.16)); corners(a, b, 7, 0.7); });
  };
}
// The shared metals with this piece's own painting on them. Its big flat sides would mirror the shared cream horizon as a haze, so it has
// skies of its own: cool blue from above and deep blue below for the iron, all honey for the brass.
const sky = (key, stops) => { const t = paint('brzEnv:' + key, 32, 128, 0, (g) => { const q = g.createLinearGradient(0, 0, 0, 128); for (const [a, c] of stops) q.addColorStop(a, c); g.fillStyle = q; g.fillRect(0, 0, 32, 128); }, { repeat: false }); if (t) t.mapping = THREE.EquirectangularReflectionMapping; return t; };
const ironSky = () => sky('iron', [[0, '#7fa8ea'], [0.25, '#cfe2ff'], [0.38, '#a9bfe8'], [0.48, '#6878a8'], [0.55, '#414a74'], [0.75, '#2f3354'], [1, '#4c4a70']]);
const brassSky = () => sky('brass', [[0, '#ffd24a'], [0.25, '#fff2a0'], [0.38, '#ffe070'], [0.5, '#ffb92e'], [0.6, '#c9701c'], [0.8, '#a85a18'], [1, '#d98a2a']]);
const own = new Map();
function painted(key, src, map, tune) { if (own.has(key)) return own.get(key); const m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; m.map = map; if (m.emissiveMap) m.emissiveMap = map; tune?.(m); own.set(key, m); return m; }
const once = (key, w, h, fn) => paint('brz:' + key, w, h, 0, fn, { repeat: false });
const ironMat = (c) => painted('iron' + c, H.iron(0xffffff), once('iron' + c, 256, 256, paintIron(c)), (m) => { m.reflectivity = 0.2; m.envMap = ironSky(); });
// brass: white paint over the metal's own colour. Across = across the strap, a pressed rib down the middle; the last quarter is plain for the collar
const brassMat = (c) => painted('brass' + c, H.brass(new THREE.Color(c).getHex()), once('brass', 64, 64, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); const q = g.createLinearGradient(0, 0, 48, 0);
  for (const [t, k] of [[0, '#ffffff'], [0.09, '#ffffff'], [0.15, '#f0bd7c'], [0.42, '#ffeac0'], [0.47, '#ffffff'], [0.53, '#ffffff'], [0.58, '#e6b06c'], [0.85, '#dc9f5a'], [0.91, '#ffffff'], [1, '#ffffff']]) q.addColorStop(t, k);
  g.fillStyle = q; g.fillRect(0, 0, 48, 64); const v = g.createLinearGradient(0, 0, 0, 64); for (const [t, k] of [[0, 'rgba(255,255,255,0.75)'], [0.1, 'rgba(255,255,255,0)'], [0.85, 'rgba(196,110,40,0)'], [1, 'rgba(196,110,40,0.45)']]) v.addColorStop(t, k); g.fillStyle = v; g.fillRect(0, 0, 48, 64); const p = g.createLinearGradient(0, 0, 0, 64); p.addColorStop(0, '#ffffff'); p.addColorStop(0.5, '#ffeecb'); p.addColorStop(1, '#dba468'); g.fillStyle = p; g.fillRect(48, 0, 16, 64);
}), (m) => { m.emissiveIntensity = 0.2; m.reflectivity = 0.4; m.envMap = brassSky(); });

// ------------------------------------------------------------ painted coal, twice: lit and out share one layout
// Bands: three strips of coal edge (high, middle, low on the lump; the top of a strip is the edge of a facet, its foot the middle of the facet),
// then the inside of the bowl (low to high), then the ember bed.
const CO = { high: [0, 40], mid: [40, 80], low: [80, 120], inside: [120, 160], bed: [160, 256] };
const cv = (row, k) => 1 - mix(CO[row][1] - 0.7, CO[row][0] + 0.7, k) / 256;
const paintCoal = (lit) => (g) => {
  const R = rng(9), core = lit ? '#4a2230' : '#37354a'; g.fillStyle = core; g.fillRect(0, 0, 256, 256);
  const strip = (name, stops) => { const [a, b] = CO[name], q = g.createLinearGradient(0, a, 0, b); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, a, 256, b - a); };
  const crack = (name, n, cols) => { const [a, b] = CO[name]; g.save(); g.beginPath(); g.rect(0, a, 256, b - a); g.clip(); g.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = (i + R() * 0.7) * 256 / n, l = (b - a) * (0.4 + R() * 0.3), z = (R() - 0.5) * 14; for (const [c, w] of cols) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, a - 2); g.lineTo(x + z, a + l * 0.5); g.lineTo(x + z * 0.4, a + l); g.stroke(); } } g.restore(); };
  if (lit) {
    strip('high', [[0, '#d2663c'], [0.09, '#8f3a36'], [0.24, '#5c2936'], [0.55, core], [1, core]]);
    strip('mid', [[0, '#ffb040'], [0.1, '#f2681e'], [0.24, '#a8342a'], [0.5, '#5c2936'], [0.8, core], [1, core]]); crack('mid', 6, [['#a8342a', 6], ['#ff8a26', 2.4]]);
    strip('low', [[0, '#ffe67a'], [0.2, '#ffb02c'], [0.45, '#ee5a1c'], [0.75, '#8a2c2e'], [1, core]]); crack('low', 9, [['#ee5a1c', 8], ['#ffc83c', 3]]);
    strip('inside', [[0, '#5a3248'], [0.3, '#8a3436'], [0.7, '#ee6420'], [1, '#ffb52e']]);
  } else {
    strip('high', [[0, '#a7a8c4'], [0.08, '#74759a'], [0.22, '#4b4a66'], [0.5, core], [1, core]]);
    strip('mid', [[0, '#72728f'], [0.1, '#51506c'], [0.3, '#3d3b52'], [1, core]]); crack('mid', 9, [['#262338', 3]]);
    strip('low', [[0, '#211e30'], [0.4, '#28263a'], [1, core]]);
    strip('inside', [[0, '#4a4c6c'], [0.5, '#343249'], [1, '#211e2e']]);
  }
  // the bed: packed small lumps with the fire between them. Tiles sideways
  const [a, b] = CO.bed; g.fillStyle = lit ? '#ffb226' : '#1d1a29'; g.fillRect(0, a, 256, b - a);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const x = (i + (r % 2) / 2 + (R() - 0.5) * 0.3) * 256 / 9, y = a + (r + 0.5) * (b - a) / 4 + (R() - 0.5) * 5, n = 6, s = 11 + R() * 4, P = Array.from({ length: n }, (_, k) => { const q = (k + R() * 0.5) / n * TAU; return [Math.cos(q) * s * 1.12, Math.sin(q) * s * 0.9]; });
    for (const X of [x - 256, x, x + 256]) for (const [k, c] of lit ? [[1, '#ff7a1c'], [0.8, '#c8401f'], [0.52, '#8c2c2c']] : [[1, '#2c2a3e'], [0.72, '#3b394f']]) { g.fillStyle = c; g.beginPath(); P.forEach(([u, v], j) => (j ? g.lineTo(X + u * k, y + v * k) : g.moveTo(X + u * k, y + v * k))); g.fill(); } }
};
const coalMats = {};
const coalMat = (lit) => coalMats[lit] ??= (() => { const m = M(0xffffff, { tex: once(lit ? 'coalLit' : 'coalOut', 256, 256, paintCoal(lit)), rim: lit ? 0 : 0.35, glow: lit ? 0.8 : 0.06 }); return m; })();

// ------------------------------------------------------------ shapes: a soup of flat polygons, each corner { p, n, t: [u, v], c }
class Soup {
  P = []; N = []; T = []; C = [];
  face(q, out) { // fan, turned to face `out`; corners snap to a fine grid so neighbours never leave a hairline
    const ccw = q[1].p.clone().sub(q[0].p).cross(q[2].p.clone().sub(q[0].p)).dot(out) > 0;
    for (let i = 1; i < q.length - 1; i++) for (const k of ccw ? [0, i, i + 1] : [0, i + 1, i]) { const o = q[k], n = o.n || out, c = o.c ?? 1; this.P.push(...o.p.toArray().map((x) => Math.round(x * 2e4) / 2e4)); this.N.push(...n); this.T.push(...o.t); this.C.push(c, c, c); }
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.P, 3], ['normal', this.N, 3], ['uv', this.T, 2], ['color', this.C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; }
}
const polar = (r, y, a) => V3(Math.sin(a) * r, y, Math.cos(a) * r);
// Eight-sided turned part. steps: [r, y, band, soft] from foot to top, r = corner radius; `band` paints the skin from this point to the next,
// soft = no crease here. cut = width of the narrow bevel down each corner.
function octo(S, steps, { cut = 0, skip = null } = {}) {
  const nrm = steps.map(([r, y], i) => { const b = steps[i + 1]; if (!b) return null; const l = Math.hypot(b[0] - r, b[1] - y) || 1; return [(b[1] - y) / l, -(b[0] - r) / l]; }); // [out, up]
  for (let i = 0; i < steps.length - 1; i++) {
    const [r0, y0, row, s0] = steps[i], [r1, y1, , s1] = steps[i + 1]; if (!row) continue;
    const soft = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; }, n0 = s0 ? soft(nrm[i], nrm[i - 1]) : nrm[i], n1 = s1 && nrm[i + 1] ? soft(nrm[i], nrm[i + 1]) : nrm[i];
    for (let k = 0; k < 8; k++) {
      const a = k * TAU / 8, d = polar(1, 0, a), s = V3(d.z, 0, -d.x), at = (r, y, e) => d.clone().multiplyScalar(r * C8).addScaledVector(s, e * (r * S8 - cut)).setY(y), N = (n) => d.clone().multiplyScalar(n[0]).setY(n[1]);
      const u0 = (k % 2) / 2, w0 = 0.5 * cut / (2 * r0 * S8 || 1), w1 = 0.5 * cut / (2 * r1 * S8 || 1), out = N(nrm[i]);
      if (!skip?.(k, i)) S.face([{ p: at(r0, y0, -1), n: N(n0), t: [u0 + w0, vAt(row, 0)] }, { p: at(r0, y0, 1), n: N(n0), t: [u0 + 0.5 - w0, vAt(row, 0)] }, { p: at(r1, y1, 1), n: N(n1), t: [u0 + 0.5 - w1, vAt(row, 1)] }, { p: at(r1, y1, -1), n: N(n1), t: [u0 + w1, vAt(row, 1)] }], out);
      if (cut) { const e = polar(1, 0, a + TAU / 16), d2 = polar(1, 0, a + TAU / 8), s2 = V3(d2.z, 0, -d2.x), bt = (r, y) => d2.clone().multiplyScalar(r * C8).addScaledVector(s2, -(r * S8 - cut)).setY(y), E = (n) => e.clone().multiplyScalar(n[0]).setY(n[1]);
        S.face([{ p: at(r0, y0, 1), n: E(n0), t: [u0 + 0.5, vAt(row, 0)] }, { p: bt(r0, y0), n: E(n0), t: [u0 + 0.5, vAt(row, 0)] }, { p: bt(r1, y1), n: E(n1), t: [u0 + 0.5, vAt(row, 1)] }, { p: at(r1, y1, 1), n: E(n1), t: [u0 + 0.5, vAt(row, 1)] }], E(nrm[i])); }
    }
  }
}
// Forged brass bar bent along path [r, y, half width]: a blade with a ridge down its middle and a hard crease at every bend.
// It sits on the path; the back is closed from point `open` on, where it stands free.
function strap(S, a, path, th, open) {
  const d = polar(1, 0, a), s = V3(d.z, 0, -d.x), n = path.length, rows = path.map(([r, y, w], i) => {
    const p = path[Math.max(0, i - 1)], q = path[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), o = d.clone().multiplyScalar((q[1] - p[1]) / l).setY(-(q[0] - p[0]) / l), B = d.clone().multiplyScalar(r).setY(y), h = i === n - 1 ? 0.5 : 1;
    return { o, w, sec: [[-w, 0], [-w, th * 0.55 * h], [0, th * h], [w, th * 0.55 * h], [w, 0]].map(([x, z]) => B.clone().addScaledVector(s, x).addScaledVector(o, z)) }; });
  const U = [[0.01, 0.1], [0.015, 0.36], [0.36, 0.72], [0.62, 0.72], [0.36, 0.015]]; // edge | left cheek | right cheek | edge | back
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 5; k++) { if (k === 4 && i < open) continue; const j = (k + 1) % 5, A = rows[i].sec, B = rows[i + 1].sec, [u0, u1] = U[k], out = rows[i].o.clone().add(rows[i + 1].o).multiplyScalar(k === 4 ? -1 : k === 0 || k === 3 ? 0 : 1).addScaledVector(s, [-1, -0.5, 0.5, 1, 0][k]).normalize();
    const nn = B[j].clone().sub(A[k]).cross(B[k].clone().sub(A[j])).normalize(); if (nn.dot(out) < 0) nn.negate();
    S.face([[A[k], u0, 0.04], [A[j], u1, 0.04], [B[j], u1, 0.96], [B[k], u0, 0.96]].map(([p, u, v]) => ({ p, n: nn, t: [u, v] })), nn); }
  const e = rows[n - 1], up = V3().crossVectors(e.o, s); if (up.y < 0) up.negate(); S.face(e.sec.map((p) => ({ p, t: [0.02, 0.5] })), up);
}
// One lump of coal, split off with a chisel: a ball of rock cut by a dozen planes, so it has broad flat facets with four to six sides.
// The edges low on the lump burn, the ones on top are only warm.
function coalLump(S, at, r, seed, sink) {
  const R = rng(seed), pl = []; for (let i = 0; i < 10; i++) { const y = 1 - 2 * (i + 0.5) / 10, a = i * 2.4 + R() * 0.7, q = Math.sqrt(1 - y * y); pl.push({ n: V3(Math.cos(a) * q, y, Math.sin(a) * q), d: r * (0.74 + R() * 0.24) }); }
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 0.7, R() * 6, R() * 0.7)); pl.forEach((q) => q.n.applyQuaternion(turn));
  let u = R();
  for (const f of pl) {
    const e1 = V3(f.n.y, f.n.z, f.n.x).cross(f.n).normalize(), e2 = f.n.clone().cross(e1), o = f.n.clone().multiplyScalar(f.d); let Q = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([x, y]) => o.clone().addScaledVector(e1, x * r).addScaledVector(e2, y * r));
    for (const g of pl) if (g !== f) { const out = []; Q.forEach((p, i) => { const w = Q[(i + 1) % Q.length], dp = g.n.dot(p) - g.d, dw = g.n.dot(w) - g.d; if (dp <= 0) out.push(p); if (dp * dw < 0) out.push(p.clone().lerp(w, dp / (dp - dw))); }); Q = out; }
    Q = Q.filter((p, i) => p.distanceTo(Q[(i + 1) % Q.length]) > r * 0.06); if (Q.length < 3) continue;
    const mid = Q.reduce((q, p) => q.add(p), V3()).divideScalar(Q.length); if (mid.y + at.y < sink) continue;
    Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], h = (a.y + b.y) / 2 / r, row = h > 0.42 ? 'high' : h > 0 ? 'mid' : 'low', l = Math.min(0.5, a.distanceTo(b) * 0.9); u = (u + 0.37) % (1 - l);
      S.face([{ p: a.clone().add(at), t: [u, cv(row, 1)] }, { p: b.clone().add(at), t: [u + l, cv(row, 1)] }, { p: mid.clone().add(at), t: [u + l / 2, cv(row, 0)] }].map((q) => ({ ...q, n: f.n })), f.n); });
  }
}

// ------------------------------------------------------------ the brazier
const WALL = [0.525, 0.955, 0.548, 1.125]; // corner radius and height of the window wall, foot and top
// a point on side k of the window wall: x in metres from the middle, t 0..1 up, inward by `deep`
const onWall = (k, x, t, deep = 0) => { const a = k * TAU / 8, d = polar(1, 0, a), s = V3(d.z, 0, -d.x); return d.clone().multiplyScalar(mix(WALL[0], WALL[2], t) * C8 - deep).addScaledVector(s, x).setY(mix(WALL[1], WALL[3], t)); };
const ARCH = [[-0.15, 0.09], [0.15, 0.09], [0.15, 0.52], [0.108, 0.82], [0, 0.95], [-0.108, 0.82], [-0.15, 0.52]];
const CUT = 0.012;
export default {
  id: 'elem_brazier', label: 'Brazier', family: 'Hazards', size: [1.2, 1.6, 1.2],
  build(opts = {}) {
    const m = new Model(), lit = (opts.state || 'lit') === 'lit', col = { iron: IRON, brass: BRASS, ...(opts.palette || opts.$look?.palette) };
    const I = new Soup(), B = new Soup(), K = new Soup();
    // foot
    octo(I, [[0.45, 0, 'riser'], [0.47, 0.085, 'edge'], [0.452, 0.105, 'tread'], [0.35, 0.125, 'riser'], [0.35, 0.2, 'edge'], [0.332, 0.218, 'tread'], [0.23, 0.235]], { cut: CUT });
    // stem and the hammered underside of the bowl
    octo(I, [[0.23, 0.235, 'riser'], [0.13, 0.33, 'stem', 1], [0.088, 0.5, 'stem', 1], [0.088, 0.66, 'stem', 1], [0.13, 0.735]]);
    octo(I, [[0.19, 0.735, 'under'], [0.4, 0.82, 'under', 1], [0.532, 0.934]]);
    // sill, window wall, thick rim with an inside
    const wall = 3; octo(I, [[0.52, 0.925, 'edge'], [0.545, 0.935, 'edge'], [0.545, 0.955, 'edge'], [WALL[0], WALL[1], 'wall'], [WALL[2], WALL[3], 'tread'], [0.585, 1.13, 'edge'], [0.6, 1.145, 'rim'], [0.61, 1.225, 'edge'], [0.592, 1.245, 'rim'], [0.52, 1.245, 'edge'], [0.505, 1.23]], { cut: CUT, skip: (k, i) => i === wall && k % 2 === 0 });
    for (let k = 0; k < 8; k += 2) { // the four sides with a window
      const n = polar(1, 0, k * TAU / 8), W = (t) => mix(WALL[0], WALL[2], t) * S8 - CUT, uv = (x, t) => [(k / 2 % 2) / 2 + 0.25 + x / (2 * WALL[2] * S8) / 2, vAt('wall', t)];
      const O = [[-W(0), 0], [W(0), 0], [W(1), 1], [-W(1), 1]], L = (q) => q.map(([x, t]) => new THREE.Vector2(x, t));
      for (const f of THREE.ShapeUtils.triangulateShape(L(O), [L([...ARCH].reverse())])) I.face(f.map((i) => { const [x, t] = i < 4 ? O[i] : ARCH[ARCH.length - 1 - (i - 4)]; return { p: onWall(k, x, t), t: uv(x, t) }; }), n);
      ARCH.forEach((q, i) => { const w = ARCH[(i + 1) % ARCH.length], inw = ([x, t]) => [x * 0.9, 0.5 + (t - 0.5) * 0.84], q1 = inw(q), w1 = inw(w), md = onWall(k, 0, 0.5).sub(onWall(k, (q[0] + w[0]) / 2, (q[1] + w[1]) / 2)).normalize(), P = -0.009;
        I.face([{ p: onWall(k, ...q), t: [0.1, vAt('edge', 0)] }, { p: onWall(k, ...w), t: [0.3, vAt('edge', 0)] }, { p: onWall(k, ...w1, P), t: [0.3, vAt('edge', 1)] }, { p: onWall(k, ...q1, P), t: [0.1, vAt('edge', 1)] }], n.clone().addScaledVector(md, -0.5).normalize()); // raised moulding
        I.face([[q1, P, 1], [w1, P, 1], [w1, 0.012, 0], [q1, 0.012, 0]].map(([x, z, v], j) => ({ p: onWall(k, ...x, z), t: [j === 1 || j === 2 ? 0.3 : 0.1, vAt('tread', v * 0.4)] })), md); // its iron lip, then the glowing depth of the wall
        K.face([[q1, 0.012, 0.8], [w1, 0.012, 0.8], [w1, 0.06, 0.2], [q1, 0.06, 0.2]].map(([x, z, v], j) => ({ p: onWall(k, ...x, z), t: [j === 1 || j === 2 ? 0.3 : 0.1, cv('inside', v)] })), md); });
    }
    // inside: embers behind the windows, the hot throat of the bowl, the bed
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8, n = polar(1, 0, a), s = V3(n.z, 0, -n.x), at = (r, y, e) => n.clone().multiplyScalar(r * C8).addScaledVector(s, e * r * S8).setY(y), u = k / 8;
      if (k % 2 === 0) K.face([[-1, 0.94, 0], [1, 0.94, 0], [1, 1.14, 1], [-1, 1.14, 1]].map(([e, y, v]) => ({ p: at(0.485, y, e), t: [u * 0.7 + (e + 1) * 0.145, cv('bed', v * 0.8 + 0.1)] })), n);
      K.face([[-1, 0.505, 1.23, 1], [1, 0.505, 1.23, 1], [1, 0.47, 1.12, 0], [-1, 0.47, 1.12, 0]].map(([e, r, y, v]) => ({ p: at(r, y, e), t: [u + (e + 1) / 16, cv('inside', v)] })), n.clone().negate().setY(0.3).normalize());
      const up = V3(0, 1, 0); K.face([{ p: at(0.47, 1.12, -1), t: [u, cv('bed', 0.02)] }, { p: at(0.47, 1.12, 1), t: [u + 0.125, cv('bed', 0.02)] }, { p: V3(0, 1.19, 0), t: [u + 0.0625, cv('bed', 0.98)] }], up); }
    // coals: an outer ring, an inner ring, one on top. Set by hand to sit into each other
    [[0.29, 0.1, 0.14], [0.3, 0.98, 0.135], [0.29, 1.8, 0.145], [0.3, 2.66, 0.135], [0.29, 3.5, 0.14], [0.3, 4.38, 0.135], [0.29, 5.25, 0.145], [0.13, 0.6, 0.15], [0.14, 2.7, 0.16], [0.13, 4.7, 0.15]].forEach(([d, a, r], i) => coalLump(K, polar(d, (i < 7 ? 1.165 : 1.225), a), r, 40 + i, 1.14));
    // brass: knop on the stem, collar under the bowl, four straps with a rivet each
    const plainUV = (S, from) => { for (let i = from; i < S.T.length; i += 2) { S.T[i] = 0.88; } };
    const ring8 = (st) => { const f = B.T.length, y0 = st[0][1], y1 = st[st.length - 1][1]; octo(B, st); plainUV(B, f); for (let i = f / 2; i < B.T.length / 2; i++) B.T[i * 2 + 1] = clamp((B.P[i * 3 + 1] - y0) / (y1 - y0)) * 0.9 + 0.05; };
    ring8([[0.088, 0.52, 'edge'], [0.15, 0.55, 'edge'], [0.15, 0.6, 'edge'], [0.088, 0.63]]);
    ring8([[0.13, 0.69, 'edge'], [0.24, 0.715, 'edge'], [0.245, 0.765, 'edge'], [0.2, 0.785]]);
    const f = C8; for (let k = 1; k < 8; k += 2) { const a = k * TAU / 8;
      strap(B, a, [[0.2 * f, 0.772, 0.05], [0.4 * f, 0.82, 0.06], [0.545 * f, 0.93, 0.06], [0.565 * f, 1.09, 0.06], [0.612 * f, 1.15, 0.06], [0.618 * f, 1.26, 0.06], [0.63 * f, 1.32, 0.088], [0.66 * f, 1.4, 0.06], [0.71 * f, 1.47, 0.012]], 0.04, 4);
      const c = onWall(k, 0, 0.42, -0.055), n = polar(1, 0, a), s = V3(n.z, 0, -n.x), P = (r, z, q) => c.clone().addScaledVector(s, Math.cos(q) * r).addScaledVector(n, z).add(V3(0, Math.sin(q) * r, 0));
      for (let i = 0; i < 6; i++) { const q = i * TAU / 6, w = q + TAU / 6, o = s.clone().multiplyScalar(Math.cos(q + TAU / 12)).add(V3(0, Math.sin(q + TAU / 12), 0)); B.face([[0.034, -0.01, q], [0.034, -0.01, w], [0.018, 0.02, w], [0.018, 0.02, q]].map((z, j) => ({ p: P(...z), t: [0.88, j < 2 ? 0.2 : 0.8] })), o.addScaledVector(n, 0.8).normalize()); }
      B.face(Array.from({ length: 6 }, (_, i) => ({ p: P(0.018, 0.02, i * TAU / 6), t: [0.88, 0.95] })), n); }
    const coals = m.node('coals'); m.add(I.geo(), ironMat(col.iron)); m.add(B.geo(), brassMat(col.brass)); m.add(K.geo(), coalMat(lit), { in: coals, ao: !lit });
    addFlame(m, { p: [0, 1.2, 0], r: 0.38, h: 1.02 });
    const g = m.done({ ao: 0.4 }); setLit(g, lit); return g;
  },
  animate(group, t) { const f = group.getObjectByName('flame'); if (f?.visible) flicker(f, t); },
  variants: [{ label: 'Lit', opts: { state: 'lit' } }, { label: 'Out', opts: { state: 'out' } }],
  hitbox: (o = {}) => [
    { type: 'cylinder', size: [0.46, 0.22], pos: [0, 0, 0], note: 'foot, solid' }, { type: 'cylinder', size: [0.15, 0.5], pos: [0, 0.22, 0], note: 'stem, solid' }, { type: 'cylinder', size: [0.42, 0.22], pos: [0, 0.72, 0], note: 'underside of the bowl, solid' }, { type: 'cylinder', size: [0.57, 0.32], pos: [0, 0.93, 0], note: 'bowl, solid: stand on it when it is out. The four prongs above the rim are walk-through' },
    ...((o.state || 'lit') === 'lit' ? [{ type: 'cylinder', size: [0.4, 0.8], pos: [0, 1.25, 0], sensor: true, hurts: true, note: 'fire, only while lit' }] : [])],
  palette: [{ key: 'iron', label: 'Iron', design: IRON, shades: [] }, { key: 'brass', label: 'Brass', design: BRASS, shades: [] }],
  notes: 'A cast iron fire bowl with eight sides, on a slim stem and a stepped foot. Four riveted brass straps hold the bowl and stand up past the rim as prongs. Lit, the coals glow along their cracks and the fire shows through four arched windows; out, it is all dark.',
};
// Light it or put it out: swaps the paint of the `coals` node (coals, bed, windows) and shows or hides the `flame` node.
export function setLit(group, lit) {
  group.getObjectByName('coals')?.traverse((o) => { if (o.isMesh) o.material = coalMat(!!lit); }); const f = group.getObjectByName('flame'); if (f) f.visible = !!lit;
}
