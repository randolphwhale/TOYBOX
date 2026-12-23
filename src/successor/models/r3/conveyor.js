import { Model, M, THREE, TAU, paint, gearPts, mix, sstep } from '../worldkit.js';
// Third round, second pass: a real belt machine, kept calm. Two cut steel side plates with round ends hold two drums. A rubber belt
// wraps the drums, a plain steel rail is bent over each plate with square hazard blocks on its curved ends only, and the axle cogs
// turn in bearings on the outside.
// Moving parts: node `belt` (the belt's own texture scrolls, nothing in it moves) and nodes `rollerF`, `rollerB` (turn about X).
// The game calls  drive(group, metres)  with the distance travelled so far (speed x time); animate() does the same.
const SIZE = [2.3, 0.6, 4], TOP = 0.6, R = 0.24, CY = TOP - R; // belt surface: its top is the walkable height
const TH = 0.045, PITCH = 0.8, HALF = 0.8; // rubber thickness; chevron spacing (doubled on big belts); the picture covers 0.8 m x `big` each side of a centre line
const BAND = 0.2, BT = 0.035, EDGE = 0.31, RZ = R - BT; // rail: width and thickness; rail edge to belt edge; how far the plates' round ends reach, so that rail and belt end on the same line
const YEL = '#ffc91c', RUB = '#2b2a44', STEEL = 0xe3ebfb, RAIL = 0xd3d9e8, CAP = 0xa9b2cc, DARK = 0x59628c, WEB = 0x6d8ad8, COG = 0xeef3ff;

function plan(o = {}) {
  const s = o.size || SIZE, w = Math.max(1, s[0]), d = Math.max(1, s[2]), speed = o.speed ?? 3, bw = w - 2 * EDGE;
  const wide = d > 6 || bw > 3, cols = Math.max(1, Math.floor(bw / 2.2)); // big: how much larger the chevrons are where a wide belt has room for it
  return { w, d, speed, dir: speed < 0 ? -1 : 1, run: d - 2 * R - 0.004, bw, pitch: wide ? 2 * PITCH : PITCH, cols, big: wide && bw / cols > 1.9 ? 1.3 : 1 };
}
// ---------------------------------------------------------------- painted surfaces
// Belt: half of one chevron (u = distance from the centre line, mirrored by the mesh; v = along the belt, tip towards +v) on even
// rubber, with one soft moulded groove between two chevrons. k = 2 is the wide spacing of big belts, z the size of the chevron.
const beltTex = (k, z) => paint('conveyor5_belt' + k + '_' + z, 256, 256 * k, 0, (g, w, h) => {
  g.fillStyle = RUB; g.fillRect(0, 0, w, h); const y0 = (h / z - 211) / 2;
  const arm = (y, t, x1, e = 0) => { g.beginPath(); g.moveTo(0, y - e); g.lineTo(x1 + e, y - e + (x1 + e) * 0.6); g.lineTo(x1 + e, y + t + e + (x1 + e) * 0.6); g.lineTo(0, y + t + e); g.closePath(); g.fill(); };
  for (const y of [0, h]) { const q = g.createLinearGradient(0, y - 11, 0, y + 11); q.addColorStop(0, 'rgba(12,8,34,0)'); q.addColorStop(0.35, 'rgba(12,8,34,0.6)'); q.addColorStop(0.65, 'rgba(12,8,34,0.6)'); q.addColorStop(1, 'rgba(12,8,34,0)'); g.fillStyle = q; g.fillRect(0, y - 11, w, 22); }
  g.save(); g.scale(1, z); // the picture is z times wider in metres, so only its height is scaled here
  g.fillStyle = 'rgba(14,9,38,0.5)'; arm(y0, 84, 212, 4); g.fillStyle = YEL; arm(y0, 84, 212); g.fillStyle = 'rgba(255,238,140,0.6)'; arm(y0, 8, 212); g.restore(); // printed edge, paint, light leading edge
});
// Steel sheet: almost flat, a few very broad soft bands of light and no streaks. 2 m
const sheetTex = () => paint('conveyor4_sheet', 128, 128, 2, (g, w, h) => {
  g.fillStyle = '#f7f8fc'; g.fillRect(0, 0, w, h);
  for (const [x, r, c] of [[24, 26, '255,255,255,0.9'], [66, 22, '150,166,214,0.16'], [104, 20, '255,255,255,0.7']]) for (const o of [-w, 0, w]) { const q = g.createLinearGradient(x + o - r, 0, x + o + r, 0); q.addColorStop(0, `rgba(${c.replace(/[^,]*$/, '0')})`); q.addColorStop(0.5, `rgba(${c})`); q.addColorStop(1, `rgba(${c.replace(/[^,]*$/, '0')})`); g.fillStyle = q; g.fillRect(x + o - r, 0, 2 * r, h); }
});
// ---------------------------------------------------------------- shapes
function geoOf(tri) { // tri: list of [pos, normal, uv, shade]
  const g = new THREE.BufferGeometry(); for (const [k, i, n] of [['position', 0, 3], ['normal', 1, 3], ['uv', 2, 2], ['color', 3, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(tri.flatMap((v) => v[i]), n)); return g;
}
const quad = (o, a, b, c, d) => o.push(a, b, c, a, c, d);
// Flat polygon (3 or 4 points) turned to face n; ns: a normal for each point where the surface is round
function flat(t, ps, n, k = 1, ns = null) {
  const e = (i) => ps[i].map((x, j) => x - ps[0][j]), u = e(1), v = e(2), out = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0;
  const ax = Math.abs(n[0]) > 0.6 ? 0 : Math.abs(n[1]) > 0.6 ? 1 : 2, V = ps.map((p, i) => [p, ns ? ns[i] : n, ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[2], p[0]] : [p[0], p[1]], [k, k, k]]);
  for (let i = 1; i < V.length - 1; i++) out ? t.push(V[0], V[i], V[i + 1]) : t.push(V[0], V[i + 1], V[i]);
}
// Box standing on y = 0 with one crisp chamfer round its top edge (20 triangles)
function foot(w, h, d, c = 0.02) { // c = 0: only the four sides, for a part whose top and bottom are inside others
  const t = [], q = (y, k) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, z]) => [x * (w / 2 - k), y, z * (d / 2 - k)]), a = q(0, 0), b = q(h - c, 0), e = q(h, c), N = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  if (c) { flat(t, a, [0, -1, 0], 0.6); flat(t, e, [0, 1, 0]); }
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, [x, z] = N[i]; flat(t, [a[i], a[j], b[j], b[i]], [x, 0, z]); if (c) flat(t, [b[i], b[j], e[j], e[i]], [x * Math.SQRT1_2, Math.SQRT1_2, z * Math.SQRT1_2]); }
  return geoOf(t);
}
// Belt loop. Everything on the top and round both ends is laid out at true size in metres; only the hidden return run takes up
// the difference that makes a whole number of chevrons, so the picture closes without a seam at any length.
function beltGeo({ bw, run, dir, pitch, cols, big }) {
  const K = 8, e = Math.PI * R, n = Math.max(Math.ceil((run + 2 * e + 0.1) / pitch), Math.round((2 * run + 2 * e) / pitch)), low = n * pitch - run - 2 * e, path = [], f = Math.max(1, Math.round(run / 1.5));
  for (let i = 0; i <= f; i++) path.push([CY + R, run * (i / f - 0.5), run * (i / f - 0.5), 1, 0]); // y, z, metres along, normal y, normal z
  for (let i = 1; i <= K; i++) { const a = i / K * Math.PI, c = Math.cos(a), s = Math.sin(a); path.push([CY + c * R, run / 2 + s * R, run / 2 + a * R, c, s]); }
  for (let i = 1; i <= f; i++) path.push([CY - R, run * (0.5 - i / f), run / 2 + e + low * i / f, -1, 0]);
  for (let i = 1; i <= K; i++) { const a = i / K * Math.PI, c = -Math.cos(a), s = -Math.sin(a); path.push([CY + c * R, -run / 2 + s * R, run / 2 + e + low + a * R, c, s]); }
  const t = [], cw = bw / cols, lit = (y) => { const k = sstep(0.1, 0.52, y); return [mix(0.5, 1, k), mix(0.48, 1, k), mix(0.66, 1, k)]; };
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], v = (p, x, u) => [[x, p[0], p[1]], [0, p[3], p[4]], [u / HALF / big, dir * p[2] / pitch], lit(p[0])];
    for (let c = 0; c < cols; c++) { const x = -bw / 2 + c * cw, m = x + cw / 2; quad(t, v(a, x, cw / 2), v(b, x, cw / 2), v(b, m, 0), v(a, m, 0)); quad(t, v(a, m, 0), v(b, m, 0), v(b, x + cw, cw / 2), v(a, x + cw, cw / 2)); }
    for (const s of [-1, 1]) { const q = (p, k) => [[s * bw / 2, p[0] - p[3] * k, p[1] - p[4] * k], [s, 0, 0], [0.99, dir * p[2] / pitch], lit(p[0]).map((x) => x * 1.9)]; s < 0 ? quad(t, q(a, 0), q(a, TH), q(b, TH), q(b, 0)) : quad(t, q(a, 0), q(b, 0), q(b, TH), q(a, TH)); } // cut edge of the rubber
  }
  return geoOf(t);
}
// Rail: a flat steel strip bent over the plate from one end to the other. Plain steel along the run; each end carries three equal square-cut
// blocks of hazard paint. It reaches exactly to the footprint, so that two machines side by side touch without a dark
// slit; B leans the bevel's light upwards, so that the two bevels do not draw a dotted line at handheld size. The paint is vertex colour and changes exactly on an edge of the mesh, so it stays clean at any distance.
function railGeo({ run }) {
  const K = 6, A = 1.86, fl = Math.min(0.25, run * 0.3), h = BAND / 2, c = 0.016, B = 0.45, t = [], p = [], C = [YEL, RUB].map((x) => { const q = new THREE.Color(x); return [q.r, q.g, q.b]; }), ST = new THREE.Color(RAIL).toArray();
  for (let i = 0; i <= K; i++) p.push([-1, A * (1 - i / K), -run / 2]); p.push([0, 0, -run / 2 + fl], [0, 0, run / 2 - fl]); for (let i = 0; i <= K; i++) p.push([1, A * i / K, run / 2]);
  const at = ([, a, z], sd, x, q) => [x, CY + Math.cos(a) * (R + q), z + sd * Math.sin(a) * (RZ + q)], nr = (a, sd, x, y) => { const l = Math.hypot(x, y); return [x / l, y / l * Math.cos(a), sd * y / l * Math.sin(a)]; };
  const S = [[-h, 0.002, -1, 0], [-h, BT - c, -1, 0], [-h, BT - c, -B, 1], [-h + c, BT, -B, 1], [-h + c, BT, 0, 1], [h - c, BT, 0, 1], [h - c, BT, B, 1], [h, BT - c, B, 1], [h, BT - c, 1, 0], [h, 0.002, 1, 0], [h, 0.002, 0, -1], [-h, 0.002, 0, -1]];
  const last = p.length - 2, paintOf = (i) => { const k = Math.min(i, last - i); return k > K ? ST : C[Math.floor(k / 3) % 2]; }; // from the tip: yellow, black on the curve, yellow on the flat, then steel
  const v = (q, sd, [x, y, nx, ny], col) => { const P = at(q, sd, x, y), k = mix(0.74, 1, sstep(0.3, 0.55, P[1])); return [P, nr(q[1], sd, nx, ny), [P[2], x], [col[0] * k, col[1] * k * 0.98, col[2] * mix(k, 1, 0.15)]]; };
  for (let i = 0; i <= last; i++) { const col = paintOf(i), sd = i <= K ? -1 : 1; for (let j = 0; j < S.length; j += 2) quad(t, v(p[i], sd, S[j], col), v(p[i + 1], sd, S[j], col), v(p[i + 1], sd, S[j + 1], col), v(p[i], sd, S[j + 1], col)); }
  for (const [q, sd] of [[p[0], -1], [p[last + 1], 1]]) { const N = [0, -Math.sin(q[1]), sd * Math.cos(q[1])], V = [0, 1, 3, 5, 7, 9].map((k) => { const o = v(q, sd, S[k], C[0]); return [o[0], N, o[2], o[3].map((x) => x * 0.8)]; }); for (let i = 1; i < 5; i++) sd > 0 ? t.push(V[0], V[i + 1], V[i]) : t.push(V[0], V[i], V[i + 1]); }
  return geoOf(t);
}
// Side plate for side s (+1 or -1): round ends about the drum axles, windows cut into the outer face, one crisp bevel, plain back
function plateGeo({ run }, s) {
  const t = [], K = 8, c = 0.014, f = 0.05, web = 0.018, P = (p, x) => [s * x, p[1], p[0]];
  const off = (l, k) => l.map((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length], n = (u, v) => { const m = Math.hypot(v[0] - u[0], v[1] - u[1]); return [-(v[1] - u[1]) / m, (v[0] - u[0]) / m]; }, x = n(a, p), y = n(p, b), m = k / (1 + x[0] * y[0] + x[1] * y[1]); return [p[0] + (x[0] + y[0]) * m, p[1] + (x[1] + y[1]) * m]; });
  const out = []; for (const q of [1, -1]) for (let i = 0; i <= K; i++) { const a = (i / K - 0.5) * Math.PI; out.push([q * (run / 2 + Math.cos(a) * RZ), q * Math.sin(a) * R]); }
  const L = run - 0.52, n = Math.max(1, Math.round(L / 1.25)), w = L / n, holes = [], r = 0.045; if (L > 0.3) for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * w, a = w / 2 - 0.07, b = 0.115; holes.push([[a - r, -b], [a, -b + r], [a, b - r], [a - r, b], [r - a, b], [-a, b - r], [-a, r - b], [r - a, -b]].map((p) => [x + p[0], p[1]])); }
  const wide = holes.map((h) => off(h, -c)), rim = off(out, c).map((p, i) => (out[i][1] > 0.01 ? out[i] : p)), front = [rim, ...wide], all = front.flat(), V = (l) => l.map((p) => new THREE.Vector2(p[0], p[1]));
  for (const i of THREE.ShapeUtils.triangulateShape(V(front[0]), wide.map(V))) flat(t, i.map((k) => P(all[k], f)), [s, 0, 0]);
  for (const i of THREE.ShapeUtils.triangulateShape(V(out), [])) flat(t, i.map((k) => P(out[k], -f)), [-s, 0, 0], 0.55);
  // The edge under the rail is left out: nobody can see it
  const wall = (a, b, x0, x1, sg, nx, k) => { for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; if (sg > 0 && a[i][1] > -0.01 && a[j][1] > -0.01) continue; const N = (u) => { const g = a[(u + 1) % a.length], m = Math.hypot(g[0] - a[u][0], g[1] - a[u][1]); return [sg * (g[1] - a[u][1]) / m, -sg * (g[0] - a[u][0]) / m]; }, e = N(i), soft = (o) => { const q = N((o + a.length) % a.length), z = e[0] * q[0] + e[1] * q[1] > 0.85 ? [e[0] + q[0], e[1] + q[1]] : e, m = Math.hypot(z[0], z[1]), l = Math.hypot(1, nx); return [s * nx / l, z[1] / m / l, z[0] / m / l]; }, A = soft(i - 1), B = soft(i + 1); flat(t, [P(a[i], x0), P(a[j], x0), P(b[j], x1), P(b[i], x1)], [s * nx, e[1], e[0]], k, [A, B, B, A]); } };
  wall(out, out, -f, f - c, 1, 0, 1); wall(out, rim, f - c, f, 1, 1, 1);
  holes.forEach((h, i) => { wall(h, wide[i], web, f, -1, 0.45, 0.9); });
  return geoOf(t);
}
// Star-shaped plate (cog, hub) about X, facing +X: flat face and one sloping rim, c narrower at the front
function cog(pts, depth, c = 0.01) {
  const t = [], n = pts.length, W = [1, 1, 1], V = (p, k, x, nm) => [[x, p[1] * k, -p[0] * k], nm, [p[0], p[1]], W], f = depth / 2, H = Math.SQRT1_2;
  const k = (p) => 1 - c / Math.hypot(p[0], p[1]);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), e = [H * 0.6, -(b[0] - a[0]) / l * 0.9, -(b[1] - a[1]) / l * 0.9];
    t.push(V([0, 0], 1, f, [1, 0, 0]), V(a, k(a), f, [1, 0, 0]), V(b, k(b), f, [1, 0, 0])); quad(t, V(a, k(a), f, e), V(a, 1, -f, e), V(b, 1, -f, e), V(b, k(b), f, e));
  } return geoOf(t);
}
// Bearing ring about X, facing +X: [radius, x] steps from outside to inside, each a flat band
function hoop(steps, seg = 16) {
  const t = []; for (let j = 0; j < steps.length - 1; j++) { const [r0, x0] = steps[j], [r1, x1] = steps[j + 1], l = Math.hypot(r1 - r0, x1 - x0), nx = (r0 - r1) / l, nr = (x1 - x0) / l;
    const v = (r, x, i) => { const a = i / seg * TAU; return [[x, Math.cos(a) * r, Math.sin(a) * r], [nx, Math.cos(a) * nr, Math.sin(a) * nr], [Math.sin(a) * r, Math.cos(a) * r], [1, 1, 1]]; };
    for (let i = 0; i < seg; i++) r1 ? quad(t, v(r0, x0, i), v(r0, x0, i + 1), v(r1, x1, i + 1), v(r1, x1, i)) : t.push(v(r0, x0, i), v(r0, x0, i + 1), v(0, x1, i)); } return geoOf(t);
}
const webGeo = (l, h) => { const g = new THREE.PlaneGeometry(l, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * l, u.getY(i) * h); return g; };
const face = (s) => [0, s > 0 ? 0 : Math.PI, 0], disc = (r, n) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r]);

// Painted steel: the kit's metal with a broad, quiet highlight and a little blue sky light of its own, so the shaded side stays a cool
// pale steel and does not go grey. back = true is for everything but the rails: seen nearly edge-on at handheld size, the plate under a
// rail won the depth test at single samples and showed as dark specks on it, so those parts are pushed back by their own slope
const STEELM = []; const steelMat = (back) => { const i = back ? 1 : 0; if (!STEELM[i]) { let S; const b = M(0xffffff, { kind: 'metal', tex: sheetTex(), reflect: 0.3 }); S = b.clone(); S.specular.set(0x34363e); S.shininess = 24;
  S.onBeforeCompile = (s, r) => { b.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.05, 0.08, 0.14);\n#include <opaque_fragment>'); }; S.customProgramCacheKey = () => b.customProgramCacheKey() + 'conveyor'; STEELM[i] = S; if (back) { S.polygonOffset = true; S.polygonOffsetFactor = 1; S.polygonOffsetUnits = 1; } } return STEELM[i]; };
function build(opts = {}) {
  const q = plan(opts), { w, run, bw } = q, pic = beltTex(Math.round(q.pitch / PITCH), q.big), m = new Model(), steel = steelMat(true), top = steelMat(false);
  // belt, with a material and texture of its own so that every machine scrolls by itself (the picture itself is shared)
  const base = M(0xffffff, { tex: pic, glow: 0.1 }), mat = base.clone(); mat.onBeforeCompile = base.onBeforeCompile; mat.customProgramCacheKey = base.customProgramCacheKey;
  const tex = pic && pic.clone(); if (tex) { tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1); tex.anisotropy = 8; tex.needsUpdate = true; } mat.map = mat.emissiveMap = tex;
  m.add(beltGeo(q), mat, { in: m.node('belt'), ao: false });
  m.add(new THREE.BoxGeometry(w - 0.26, 0.34, run + 0.02), steel, { p: [0, 0.35, 0], tone: 0x2a2a48 }); // bed that carries the belt; it closes the inside
  const rail = railGeo(q);
  const lz = run / 2 - 0.34, legs = lz < 0.3 ? [0] : Array.from({ length: Math.max(2, Math.round(2 * lz / 2.4) + 1) }, (_, i) => i), at = (i) => (legs.length < 2 ? 0 : -lz + 2 * lz * i / (legs.length - 1));
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.1);
    m.add(rail, top, { p: [x, 0, 0], ao: false });
    m.add(plateGeo(q, s), steel, { p: [x, CY, 0], tone: STEEL, shade: (a, y) => mix(0.8, 1, sstep(-0.24, 0.1, y)) });
    m.add(webGeo(Math.max(0.1, run - 0.5), 0.3).rotateY(s * Math.PI / 2), steel, { p: [x + s * 0.018, CY, 0], tone: WEB, ao: false, shade: (a, y) => mix(1.1, 0.5, sstep(-0.15, 0.15, y)) }); // painted web behind the windows, shaded under the top flange
    for (const z of [-1, 1]) { // bearing housings
      m.add(hoop([[0.196, 0], [0.19, 0.036], [0.15, 0.036], [0.145, 0.003], [0, 0.003]]), steel, { p: [s * (w / 2 - 0.05), CY, z * run / 2], r: face(s), ao: false, shade: (x, y, zz) => (Math.hypot(y, zz) < 0.146 ? 0.42 : mix(0.85, 1.2, sstep(-0.2, 0.2, y))), tone: DARK });
    }
    for (const i of legs) { m.add(foot(0.09, 0.13, 0.3, 0), steel, { p: [x, 0.03, at(i)], tone: STEEL, shade: 0.85 }); m.add(foot(0.2, 0.06, 0.42), steel, { p: [x, 0, at(i)], tone: 0x4a4a70 }); }
  }
  for (const i of legs) m.add(foot(w - 0.3, 0.05, 0.14, 0.01), steel, { p: [0, 0.045, at(i)], tone: DARK });
  for (const [z, name] of [[1, 'rollerF'], [-1, 'rollerB']]) {
    const r = m.node(name, [0, CY, z * run / 2]);
    for (const s of [-1, 1]) {
      m.add(hoop([[R - TH + 0.004, 0], [R - TH + 0.004, 0.05]]), steel, { in: r, p: [s * bw / 2, 0, 0], r: face(s), tone: 0x3a3b5e, ao: false }); // plain dark drum end beside the belt
      m.add(hoop([[0.15, 0.05], [R - 0.014, 0.05], [R - 0.014, 0.15]]), steel, { in: r, p: [s * bw / 2, 0, 0], r: face(s), tone: CAP, ao: false }); // its steel cap
      m.add(cog(gearPts(0.13, 6, 0.036), 0.045, 0.012), steel, { in: r, p: [s * (w / 2 - 0.026), 0, 0], r: face(s), tone: COG, ao: false }); // axle cog in its bearing
      m.add(cog(disc(0.05, 6), 0.03, 0), steel, { in: r, p: [s * (w / 2 - 0.015), 0, 0], r: face(s), tone: DARK, ao: false });
    }
  }
  const g = m.done({ ao: 0.45 }); g.userData.conveyor = { map: tex, pitch: q.pitch, dir: q.dir, radius: R }; return g;
}
// Move the belt to `metres` travelled (positive = towards +Z). Belt picture and drums go exactly this far, at any size.
function drive(g, metres) {
  const c = g.userData.conveyor; if (c.map) c.map.offset.y = (((-c.dir * metres / c.pitch) % 1) + 1) % 1;
  for (const n of ['rollerF', 'rollerB']) { const r = g.getObjectByName(n); if (r) r.rotation.x = (metres / c.radius) % TAU; }
}
export default {
  id: 'conveyor', label: 'Conveyor Belt', family: 'Contraptions', size: SIZE, build, drive,
  animate(g, t, opts = {}) { drive(g, plan(opts).speed * t); },
  variants: [
    { label: 'Forward', opts: { speed: 3 } }, { label: 'Reversed', opts: { speed: -3 } },
    { label: 'Short', opts: { size: [2.3, 0.6, 2], speed: 3 } }, { label: 'Long and wide', opts: { size: [5.2, 0.6, 9], speed: 3 } },
  ],
  hitbox: (opts = {}) => { const { w, d, speed } = plan(opts); return [{ type: 'box', size: [w, TOP, d], pos: [0, 0, 0], conveyor: [0, speed], note: 'solid, carries you the way the chevrons point' }]; },
  palette: [
    { key: 'marks', label: 'Hazard blocks and chevrons', design: '#ffc91c', shades: [] }, { key: 'frame', label: 'Frame', design: '#e3ebfb', shades: ['#eef3ff', '#d3d9e8', '#a9b2cc', '#59628c'] }, { key: 'panel', label: 'Side panels', design: '#6d8ad8', shades: ['#2a2a48'] },
  ],
  paletteKeeps: ['#2b2a44', '#4a4a70', '#3a3b5e'],
  notes: 'A dark rubber belt that wraps round two drums, with yellow chevrons printed on it. They move at the real belt speed and point the way you are carried. Build 42\'s dark belt, yellow chevrons, turning rollers, metal sides and yellow and black paint are all kept, but the rails are now plain steel with the hazard paint only on their curved ends. Longer belts get more side panels and feet, and big belts space their chevrons out, so nothing stretches.',
};
