import { Model, M, THREE, TAU, extrude, smooth, paint, gearPts, mix, sstep } from '../worldkit.js';
// Third round: a real belt machine. Two cut steel side plates with round ends hold two drums. A ribbed rubber belt wraps the drums,
// a bent steel band with painted hazard stripes sits over each plate, and the axle cogs turn in bearings on the outside.
// Moving parts: node `belt` (the belt's own texture scrolls, nothing in it moves) and nodes `rollerF`, `rollerB` (turn about X).
// The game calls  drive(group, metres)  with the distance travelled so far (speed x time); animate() does the same.
const SIZE = [2.3, 0.6, 4], TOP = 0.6, R = 0.24, CY = TOP - R; // belt surface: its top is the walkable height
const TH = 0.045, PITCH = 0.8, HALF = 0.8; // rubber thickness; one chevron every 0.8 m; the picture covers 0.8 m each side of a centre line
const BAND = 0.2, BT = 0.035, EDGE = 0.31, DRUM = EDGE - 0.165; // hazard band: width and thickness; rail edge to belt edge; the bit of drum you see between them
const YEL = '#ffc91c', RUB = '#302f45', STEEL = 0xe3ebfb, DARK = 0x59628c, WEB = 0x6d8ad8, COG = 0xffc21c;

function plan(o = {}) {
  const s = o.size || SIZE, w = Math.max(1, s[0]), d = Math.max(1, s[2]), speed = o.speed ?? 3;
  return { w, d, speed, dir: speed < 0 ? -1 : 1, run: d - 2 * (R + BT) - 0.004, bw: w - 2 * EDGE };
}
// ---------------------------------------------------------------- painted surfaces
// Belt: half of one chevron (u = distance from the centre line, mirrored by the mesh; v = along the belt, tip towards +v), two moulded ribs.
const beltTex = () => paint('conveyor3_belt', 256, 256, 0, (g, w, h) => {
  g.fillStyle = RUB; g.fillRect(0, 0, w, h);
  const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(118,122,176,0.30)'); q.addColorStop(0.75, 'rgba(118,122,176,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); // broad sheen where feet polish it
  const arm = (y0, t, x1, grow = 0) => { for (const o of [-h, 0, h]) { g.beginPath(); g.moveTo(0, y0 + o - grow); g.lineTo(x1 + grow, y0 + o - grow + (x1 + grow) * 0.6); g.lineTo(x1 + grow, y0 + o + t + grow + (x1 + grow) * 0.6); g.lineTo(0, y0 + o + t + grow); g.closePath(); g.fill(); } };
  // Ribs, 0.4 m apart: lit crest, shadow at each foot. Drawn again faintly over the paint, so it reads as printed on ribbed rubber
  const ribs = (k) => { for (const y of [0, h / 2]) { g.fillStyle = `rgba(16,10,46,${0.5 * k})`; g.fillRect(0, y, w, 6); g.fillRect(0, y + 26, w, 8); g.fillStyle = `rgba(205,212,255,${0.17 * k})`; g.fillRect(0, y + 6, w, 20); g.fillStyle = `rgba(235,238,255,${0.3 * k})`; g.fillRect(0, y + 8, w, 6); } };
  ribs(1); g.fillStyle = 'rgba(18,12,46,0.55)'; arm(34, 84, 212, 5); // dark printed edge
  g.fillStyle = YEL; arm(34, 84, 212);
  g.fillStyle = 'rgba(255,240,140,0.75)'; arm(34, 9, 212); // light leading edge of the paint
  g.save(); g.beginPath(); for (const o of [-h, 0, h]) { g.moveTo(0, 34 + o); g.lineTo(212, 34 + o + 127); g.lineTo(212, 34 + o + 211); g.lineTo(0, 34 + o + 84); g.closePath(); } g.clip(); ribs(0.42); g.restore();
});
// Hazard band: u = one yellow and one black stripe, v = across the band, with a worn light lip and a darker foot on both long edges.
const hazardTex = () => paint('conveyor3_hazard', 256, 128, [1, 1], (g, w, h) => {
  g.fillStyle = YEL; g.fillRect(0, 0, w, h); g.fillStyle = RUB;
  for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(o + 10, 0); g.lineTo(o + 10 + w * 0.48, 0); g.lineTo(o + 10 + w * 0.48 + h * 0.85, h); g.lineTo(o + 10 + h * 0.85, h); g.closePath(); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(0, 12, w, 7); g.fillRect(0, h - 19, w, 7); g.fillStyle = 'rgba(40,20,60,0.22)'; g.fillRect(0, 0, w, 12); g.fillRect(0, h - 12, w, 12);
});
// ---------------------------------------------------------------- shapes
function geoOf(tri) { // tri: list of [pos, normal, uv, shade]
  const g = new THREE.BufferGeometry(); for (const [k, i, n] of [['position', 0, 3], ['normal', 1, 3], ['uv', 2, 2], ['color', 3, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(tri.flatMap((v) => v[i]), n)); return g;
}
const quad = (o, a, b, c, d) => o.push(a, b, c, a, c, d);
// Box with one flat, crisp chamfer (44 triangles), centred on x and z, standing on y = 0
function cbox(w, h, d, c = 0.015) {
  const H = [w / 2, h / 2, d / 2], P = (s, k) => s.map((v, i) => v * (H[i] - (i === k ? 0 : c)) + (i === 1 ? h / 2 : 0)), t = [];
  const add = (ps, n, k = 1) => { const l = Math.hypot(...n); n = n.map((x) => x / l); const e = (i, j) => ps[j].map((x, k) => x - ps[i][k]), u = e(0, 1), v = e(0, 2), cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) ps.reverse();
    const ax = Math.abs(n[0]) > 0.6 ? 0 : Math.abs(n[1]) > 0.6 ? 1 : 2, V = ps.map((p) => [p, n, ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[2], p[0]] : [p[0], p[1]], [k, k, k]]); t.push(V[0], V[1], V[2]); if (V[3]) t.push(V[0], V[2], V[3]); };
  for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3; for (const s of [1, -1]) { const q = (i, j) => { const v = [0, 0, 0]; v[k] = s; v[a] = i; v[b] = j; return v; }, n = q(0, 0);
    add([q(1, 1), q(-1, 1), q(-1, -1), q(1, -1)].map((v) => P(v, k)), n);
    for (const r of [1, -1]) { const e = (j) => { const v = [0, 0, 0]; v[k] = s; v[a] = r; v[b] = j; return v; }; add([P(e(1), k), P(e(-1), k), P(e(-1), a), P(e(1), a)], e(0)); } } }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) add([P([x, y, z], 0), P([x, y, z], 1), P([x, y, z], 2)], [x, y, z], 0.7);
  return geoOf(t);
}
// Belt loop. Everything on the top and round both ends is laid out at true size in metres; only the hidden return run takes up
// the difference that makes a whole number of chevrons, so the picture closes without a seam at any length.
function beltGeo({ bw, run, dir }) {
  const K = 8, e = Math.PI * R, n = Math.max(1, Math.round((2 * run + 2 * e) / PITCH)), low = Math.max(0.1, n * PITCH - run - 2 * e), path = [], f = Math.max(1, Math.round(run / 1.5));
  for (let i = 0; i <= f; i++) path.push([CY + R, run * (i / f - 0.5), run * (i / f - 0.5), 1, 0]); // y, z, metres along, normal y, normal z
  for (let i = 1; i <= K; i++) { const a = i / K * Math.PI, c = Math.cos(a), s = Math.sin(a); path.push([CY + c * R, run / 2 + s * R, run / 2 + a * R, c, s]); }
  for (let i = 1; i <= f; i++) path.push([CY - R, run * (0.5 - i / f), run / 2 + e + low * i / f, -1, 0]);
  for (let i = 1; i <= K; i++) { const a = i / K * Math.PI, c = -Math.cos(a), s = -Math.sin(a); path.push([CY + c * R, -run / 2 + s * R, run / 2 + e + low + a * R, c, s]); }
  const t = [], cols = Math.max(1, Math.floor(bw / 2.1)), cw = bw / cols, lit = (y) => { const k = sstep(0.1, 0.52, y); return [mix(0.5, 1, k), mix(0.48, 1, k), mix(0.66, 1, k)]; };
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], v = (p, x, u) => [[x, p[0], p[1]], [0, p[3], p[4]], [u / HALF, dir * p[2] / PITCH], lit(p[0])];
    for (let c = 0; c < cols; c++) { const x = -bw / 2 + c * cw, m = x + cw / 2; quad(t, v(a, x, cw / 2), v(b, x, cw / 2), v(b, m, 0), v(a, m, 0)); quad(t, v(a, m, 0), v(b, m, 0), v(b, x + cw, cw / 2), v(a, x + cw, cw / 2)); }
    for (const s of [-1, 1]) { const q = (p, k) => [[s * bw / 2, p[0] - p[3] * k, p[1] - p[4] * k], [s, 0, 0], [0.99, dir * p[2] / PITCH], lit(p[0]).map((x) => x * 1.9)]; s < 0 ? quad(t, q(a, 0), q(a, TH), q(b, TH), q(b, 0)) : quad(t, q(a, 0), q(b, 0), q(b, TH), q(a, TH)); } // cut edge of the rubber
  }
  return geoOf(t);
}
// Hazard band: a flat steel strip bent over the plate from one end to the other. side mirrors the stripes; they lean the way it carries you.
function bandGeo({ run, dir }, side) {
  const K = 6, A = 1.86, r = R + BT, e = A * r, L = run + 2 * e, p = [], f = Math.max(1, Math.round(run / 1.5));
  for (let i = 0; i <= K; i++) { const a = A * (1 - i / K); p.push([-1, a, -run / 2 - a * r]); } for (let i = 1; i < f; i++) p.push([0, 0, run * (i / f - 0.5)]); for (let i = 0; i <= K; i++) { const a = A * i / K; p.push([1, a, run / 2 + a * r]); }
  const n = Math.max(3, Math.round(L / 0.62)), h = BAND / 2 - 0.002, c = 0.011, t = [];
  const at = ([s, a, m], x, q) => [x, CY + Math.cos(a) * (R + q), s === 0 ? m : s * run / 2 + s * Math.sin(a) * (R + q)], nr = ([s, a], x, y) => { const l = Math.hypot(x, y); return [x / l, y / l * Math.cos(a), s * y / l * Math.sin(a)]; };
  const S = [[-h, 0.002, -1, 0], [-h, BT - c, -1, 0], [-h, BT - c, -1, 1], [-h + c, BT, -1, 1], [-h + c, BT, 0, 1], [h - c, BT, 0, 1], [h - c, BT, 1, 1], [h, BT - c, 1, 1], [h, BT - c, 1, 0], [h, 0.002, 1, 0], [h, 0.002, 0, -1], [-h, 0.002, 0, -1]];
  const v = (q, [x, y, nx, ny]) => { const k = mix(0.72, 1, sstep(0.3, 0.55, at(q, x, y)[1])); return [at(q, x, y), nr(q, nx, ny), [dir * q[2] / L * n + 0.24, 0.5 - side * x / BAND * 0.98], [k, k * 0.98, mix(k, 1, 0.15)]]; };
  for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < S.length; j += 2) quad(t, v(p[i], S[j]), v(p[i + 1], S[j]), v(p[i + 1], S[j + 1]), v(p[i], S[j + 1]));
  for (const [q, s] of [[p[0], -1], [p[p.length - 1], 1]]) { const N = [0, -Math.sin(q[1]), s * Math.cos(q[1])], V = [S[0], S[1], S[3], S[5], S[7], S[9]].map((k) => { const o = v(q, k); return [o[0], N, o[2], [0.8, 0.78, 0.85]]; }); for (let i = 1; i < 5; i++) s > 0 ? t.push(V[0], V[i + 1], V[i]) : t.push(V[0], V[i], V[i + 1]); }
  return geoOf(t);
}
// Side plate: round ends about the drum axles, with windows cut through it
function plateGeo({ run }) {
  const out = [], K = 8; for (const s of [1, -1]) for (let i = 0; i <= K; i++) { const a = (i / K - 0.5) * Math.PI; out.push([s * (run / 2 + Math.cos(a) * R), s * Math.sin(a) * R, 0]); }
  const L = run - 0.56, n = Math.max(1, Math.round(L / 1.25)), p = L / n, holes = []; if (L > 0.3) for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * p, a = p / 2 - 0.07, b = 0.115; holes.push([[x - a, -b, 0.05], [x - a, b, 0.05], [x + a, b, 0.05], [x + a, -b, 0.05]]); }
  return smooth(extrude(out, 0.1, { bevel: 0.014, round: 0, bseg: 1, steps: 1, holes }), 0.82); // flat faces, one crisp bevel
}
// Star-shaped plate (cog, disc) about X, facing +X: flat face, one crisp chamfer, flat rim. back: also close the far side
function cog(pts, depth, c = 0.01, back = false) {
  const t = [], n = pts.length, W = [1, 1, 1], V = (p, k, x, nm) => [[x, p[1] * k, -p[0] * k], nm, [p[0], p[1]], W], f = depth / 2, H = Math.SQRT1_2;
  const k = (p) => 1 - c / Math.hypot(p[0], p[1]);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ny = -(b[0] - a[0]) / l, nz = -(b[1] - a[1]) / l;
    t.push(V([0, 0], 1, f, [1, 0, 0]), V(a, k(a), f, [1, 0, 0]), V(b, k(b), f, [1, 0, 0])); if (back) t.push(V([0, 0], 1, -f, [-1, 0, 0]), V(b, 1, -f, [-1, 0, 0]), V(a, 1, -f, [-1, 0, 0]));
    if (c) { const e = [H, ny * H, nz * H]; quad(t, V(a, k(a), f, e), V(a, 1, f - c, e), V(b, 1, f - c, e), V(b, k(b), f, e)); } const e = [0, ny, nz]; quad(t, V(a, 1, f - c, e), V(a, 1, -f, e), V(b, 1, -f, e), V(b, 1, f - c, e));
  } return geoOf(t);
}
// Bearing ring about X, facing +X: [radius, x] steps from outside to inside, each a flat band
function hoop(steps, seg = 16) {
  const t = []; for (let j = 0; j < steps.length - 1; j++) { const [r0, x0] = steps[j], [r1, x1] = steps[j + 1], l = Math.hypot(r1 - r0, x1 - x0), nx = (r0 - r1) / l, nr = (x1 - x0) / l;
    const v = (r, x, i) => { const a = i / seg * TAU; return [[x, Math.cos(a) * r, Math.sin(a) * r], [nx, Math.cos(a) * nr, Math.sin(a) * nr], [Math.sin(a) * r, Math.cos(a) * r], [1, 1, 1]]; };
    for (let i = 0; i < seg; i++) quad(t, v(r0, x0, i), v(r0, x0, i + 1), v(r1, x1, i + 1), v(r1, x1, i)); } return geoOf(t);
}
const webGeo = (l, h) => { const g = new THREE.PlaneGeometry(l, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * l, u.getY(i) * h); return g; };
const TURN = [0, Math.PI / 2, 0], face = (s) => [0, s > 0 ? 0 : Math.PI, 0], disc = (r, n) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r]);

// Brushed steel: the kit's metal with a broader, quieter highlight, so that no turning facet flashes white
let STEELM; const steelMat = () => { if (!STEELM) { const b = M(0xffffff, { kind: 'metal', tex: 'metal', reflect: 0.32 }); STEELM = b.clone(); STEELM.onBeforeCompile = b.onBeforeCompile; STEELM.customProgramCacheKey = b.customProgramCacheKey; STEELM.specular.set(0x34363e); STEELM.shininess = 24; } return STEELM; };
function build(opts = {}) {
  const q = plan(opts), { w, run, bw } = q, m = new Model(), steel = steelMat();
  // belt, with a material and texture of its own so that every machine scrolls by itself (the picture itself is shared)
  const base = M(0xffffff, { tex: beltTex(), glow: 0.1 }), mat = base.clone(); mat.onBeforeCompile = base.onBeforeCompile; mat.customProgramCacheKey = base.customProgramCacheKey;
  const tex = beltTex() && beltTex().clone(); if (tex) { tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1); tex.anisotropy = 8; tex.needsUpdate = true; } mat.map = mat.emissiveMap = tex;
  m.add(beltGeo(q), mat, { in: m.node('belt'), ao: false });
  m.add(new THREE.BoxGeometry(w - 0.26, 0.34, run + 0.02), steel, { p: [0, 0.35, 0], tone: 0x3a3d66 }); // bed that carries the belt; it closes the inside
  const band = M(0xffffff, { tex: hazardTex(), kind: 'gloss', reflect: 0.03, glow: 0.05 }), plate = plateGeo(q);
  const lz = run / 2 - 0.34, legs = lz < 0.3 ? [0] : Array.from({ length: Math.max(2, Math.round(2 * lz / 2.4) + 1) }, (_, i) => i), at = (i) => (legs.length < 2 ? 0 : -lz + 2 * lz * i / (legs.length - 1));
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.1);
    m.add(bandGeo(q, s), band, { p: [x, 0, 0], ao: false });
    m.add(plate, steel, { p: [x, CY, 0], r: TURN, tone: STEEL, shade: (a, y, z, nx, ny, nz) => mix(0.74, 1, sstep(-0.24, 0.1, y)) * (nz * s < -0.5 ? 0.55 : 1) });
    m.add(webGeo(Math.max(0.1, run - 0.5), 0.3).rotateY(s * Math.PI / 2), steel, { p: [x + s * 0.018, CY, 0], tone: WEB, ao: false, shade: (a, y) => mix(1.1, 0.5, sstep(-0.15, 0.15, y)) }); // painted web behind the windows, shaded under the top flange
    for (const z of [-1, 1]) { // bearing housings
      m.add(hoop([[0.203, 0], [0.203, 0.026], [0.191, 0.036], [0.15, 0.036], [0.145, 0.003], [0.03, 0.003]]), steel, { p: [s * (w / 2 - 0.05), CY, z * run / 2], r: face(s), ao: false, shade: (x, y, zz) => (Math.hypot(y, zz) < 0.146 ? 0.42 : mix(0.85, 1.2, sstep(-0.2, 0.2, y))), tone: DARK });
    }
    for (const i of legs) { m.add(cbox(0.15, 0.13, 0.3), steel, { p: [x, 0.03, at(i)], tone: STEEL, shade: 0.85 }); m.add(cbox(0.2, 0.06, 0.42), steel, { p: [x, 0, at(i)], tone: 0x4a4a70 }); }
  }
  for (const i of legs) m.add(cbox(w - 0.3, 0.05, 0.14, 0.01), steel, { p: [0, 0.045, at(i)], tone: DARK });
  for (const [z, name] of [[1, 'rollerF'], [-1, 'rollerB']]) {
    const r = m.node(name, [0, CY, z * run / 2]);
    for (const s of [-1, 1]) {
      m.add(cog(gearPts(R - TH + 0.014, 8, 0.05), DRUM, 0, true), steel, { in: r, p: [s * (bw / 2 + 0.003 + DRUM / 2), 0, 0], r: face(s), tone: 0x5c658f, ao: false }); // toothed drum end beside the belt
      m.add(cog(gearPts(0.13, 6, 0.036), 0.045, 0.012), steel, { in: r, p: [s * (w / 2 - 0.026), 0, 0], r: face(s), tone: COG, ao: false }); // axle cog in its bearing
      m.add(cog(disc(0.05, 6), 0.03, 0), steel, { in: r, p: [s * (w / 2 - 0.015), 0, 0], r: face(s), tone: DARK, ao: false });
    }
  }
  const g = m.done({ ao: 0.45 }); g.userData.conveyor = { map: tex, pitch: PITCH, dir: q.dir, radius: R }; return g;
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
    { key: 'marks', label: 'Stripes and chevrons', design: '#ffc91c', shades: ['#ffc21c'] }, { key: 'frame', label: 'Frame', design: '#e3ebfb', shades: ['#59628c', '#5c658f'] }, { key: 'panel', label: 'Side panels', design: '#6d8ad8', shades: ['#3a3d66'] },
  ],
  paletteKeeps: ['#302f45', '#4a4a70'],
  notes: 'A black ribbed rubber belt that wraps round two steel drums, with yellow chevrons printed on it. They move at the real belt speed and point the way you are carried. Build 42\'s black belt, yellow chevrons, turning rollers, metal sides and yellow and black stripes are all kept. Longer belts get more chevrons, side panels and feet, and wide belts get chevrons side by side, so nothing stretches.',
};
