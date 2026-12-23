// Buzz Saw, third round: a ground steel blade on an axle with two flanged wheels, like one wheelset of a train. The wheels run on two
// yellow rails, the blade hangs through the slot between two rows of black plates, and the rails curl up where the run ends.
// Origin = START of the run on the ground; the axle rides 0.3 m above it. opts.offset = where the run ends.
import { Model, THREE, TAU, V3, lathe, smooth, spread, paint, rng, wrapDraw } from '../worldkit.js';
import { steel, iron, enamel } from './_h_metal.js';
const AXLE = 0.3, TEETH = 12, TIP = 1.05, REACH = 1.1, HALF = 0.42, TOP = 0.16, SLOT = 0.135; // REACH: the bed goes on past the axle at each end so the slot is long enough; HALF, TOP: half width and height of the track; SLOT: half width of the slot, wide enough for the plates, their bolts and the rim of the hub
const STEEL = 0xd3dcec, RED = 0xe8322f, YELLOW = 0xffcf21, BLACK = 0x3f4463;
const endOf = (o = {}) => o.offset || [0, 0, o.length ?? 6];
// The track's own frame has Z along the run and Y towards the blade. Works flat, sloped and straight up.
function frame(o) {
  const e = V3(...endOf(o)), len = e.length(), flat = Math.hypot(e.x, e.z), yaw = flat > 0.1 ? Math.atan2(e.x, e.z) : 0;
  const F = len > 0.01 ? e.clone().divideScalar(len) : V3(0, 0, 1), R = flat > 0.1 ? V3(Math.cos(yaw), 0, -Math.sin(yaw)) : V3(-Math.sign(F.y) || 1, 0, 0), U = F.clone().cross(R);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F)), mid = e.clone().multiplyScalar(0.5).add(V3(0, AXLE, 0)).addScaledVector(U, -AXLE);
  return { len, yaw, q, mid, e };
}

// ---------- flat faces with their own place in a painted texture. A corner is [x, y, z, u, v, brightness = 1]
function skin() {
  const P = [], T = [], C = [], a = V3(), b = V3();
  const face = (q, out) => { const flip = a.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]).cross(b.set(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2])).dot(out) < 0;
    for (let i = 1; i < q.length - 1; i++) for (const k of flip ? [0, i + 1, i] : [0, i, i + 1]) { const c = q[k], s = c[5] ?? 1; P.push(c[0], c[1], c[2]); T.push(c[3], c[4]); C.push(s, s, s); } };
  const done = (cos = 0.97) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('uv', new F(T, 2)); g.setAttribute('color', new F(C, 3)); return smooth(g, cos); };
  return { face, done };
}

// ---------- the blade: twelve hooked teeth that lead with their cutting face, a wide ground edge, real gullets
const S = TAU / TEETH; // [share of the pitch, radius, width of the ground edge up to the next point], from the tip down the back
const TOOTH = [[0, TIP, 0.075], [0.28, 0.99, 0.075], [0.55, 0.895, 0.055], [0.77, 0.815, 0.03], [0.93, 0.798, 0.03], [1.06, 0.825, 0.035], [1.09, 0.87, 0.05]];
const RIM = [], EDGE = [];
for (let i = 0; i < TEETH; i++) for (const [u, r, w] of TOOTH) { const a = (i + u) * S; RIM.push([Math.cos(a) * r, Math.sin(a) * r, w]); }
RIM.forEach((p, i) => { // where the ground edge meets the flat plate: every side moved inwards by its own width
  const n = RIM.length, a = RIM[(i + n - 1) % n], b = RIM[(i + 1) % n], L = (A, B, w) => { const dx = B[0] - A[0], dy = B[1] - A[1], m = Math.hypot(dx, dy); return [-dy / m, dx / m, (dx * A[1] - dy * A[0]) / m + w]; };
  const [x1, y1, c1] = L(a, p, a[2]), [x2, y2, c2] = L(p, b, p[2]), d = x1 * y2 - x2 * y1; EDGE.push(Math.abs(d) < 0.05 ? [p[0] + x2 * p[2], p[1] + y2 * p[2]] : [(c1 * y2 - c2 * y1) / d, (x1 * c2 - x2 * c1) / d]);
});
const PIC = 2.14; // metres across the painted blade
function crescents(g, k, light, dark) {
  const c = g.canvas.width / 2, taper = (t) => Math.min(1, t * 7) ** 0.6 * (1 - t), one = (a, len, r, wide, col) => { g.fillStyle = col; g.beginPath(); for (const s of [1, -1]) for (let i = 0; i <= 24; i++) { const t = (s > 0 ? i : 24 - i) / 24, q = r + s * wide * taper(t) / 2, b = a + len * t; g.lineTo(c + Math.cos(b) * q * k, c - Math.sin(b) * q * k); } g.fill(); };
  [[0.575, 0.06, 2.2], [0.665, 0.085, 1.9], [0.755, 0.05, 1.7]].forEach(([r, wide, len], i) => { for (let j = 0; j < 3; j++) { const a = j * TAU / 3 + i * 0.75; if (dark) one(a + 1.0, len * 0.8, r + 0.012, wide * 0.8, dark); one(a, len, r, wide, light); } });
}
const bladePaint = () => paint('sawBlade', 256, 256, 0, (g, w) => {
  const c = w / 2, k = w / PIC, path = (l) => { g.beginPath(); l.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](c + x * k, c - y * k)); g.closePath(); };
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w);
  g.save(); path(EDGE); g.clip(); g.fillStyle = '#c4cee6'; g.fillRect(0, 0, w, w);
  // grind marks: long crescents round the axle, each sharp in front and thinning out behind the spin
  crescents(g, k, '#ffffff', 'rgba(104,112,186,0.5)');
  const q = g.createRadialGradient(c, c, 0.44 * k, c, c, 0.6 * k); q.addColorStop(0, 'rgba(66,62,120,0.6)'); q.addColorStop(1, 'rgba(66,62,120,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); // shade of the hexagonal plate
  g.restore(); path(EDGE); g.strokeStyle = 'rgba(92,98,150,0.6)'; g.lineWidth = 2.2; g.stroke(); // the step up to the ground edge
}, { repeat: false });
const glowPaint = () => paint('sawGlow', 128, 128, 0, (g, w) => { const k = w / PIC; g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w); g.beginPath(); EDGE.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](w / 2 + x * k, w / 2 - y * k)); g.fillStyle = '#9ca2bc'; g.fill(); crescents(g, k, '#f0f2f8'); }, { repeat: false }); // the ground edges stay bright in the shade
function bladeGeo() {
  const T = 0.045, E = 0.012, n = RIM.length, k = skin(), uv = (p) => [0.5 + p[0] / PIC, 0.5 + p[1] / PIC], set = (i) => (i % TOOTH.length ? 0 : (i / TOOTH.length) % 2 ? 0.022 : -0.022); // teeth lean out left and right in turn
  const at = (p, z, s) => [p[0], p[1], z, ...uv(p), s], tri = THREE.ShapeUtils.triangulateShape(EDGE.map(([x, y]) => new THREE.Vector2(x, y)), []);
  for (const s of [1, -1]) { const out = V3(0, 0, s); for (const t of tri) k.face(t.map((i) => at(EDGE[i], s * T, 1)), out);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.face([at(RIM[i], s * E + set(i), 1.12), at(RIM[j], s * E + set(j), 1.12), at(EDGE[j], s * T, 1.12)], out); k.face([at(RIM[i], s * E + set(i), 1.12), at(EDGE[j], s * T, 1.12), at(EDGE[i], s * T, 1.12)], out);
      if (s > 0) k.face([at(RIM[i], E + set(i), 1.2), at(RIM[j], E + set(j), 1.2), at(RIM[j], -E + set(j), 1.2), at(RIM[i], -E + set(i), 1.2)], V3(RIM[j][1] - RIM[i][1], RIM[i][0] - RIM[j][0], 0)); } }
  return k.done(0.97).rotateY(Math.PI / 2);
}

// speed streaks: from three of the tips a thin pale tail trails along the path of the teeth
const blur = () => { if (mats.has('blur')) return mats.get('blur'); const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }); mats.set('blur', m); return m; };
function streaks() { const k = skin(); for (let i = 0; i < 3; i++) for (let j = 0; j < 12; j++) { const p = (t, o) => { const a = i / 3 * TAU + 0.03 + t * 1.45, r = TIP - 0.012 - o * 0.085 * (1 - t) ** 1.2; return [0, Math.sin(a) * r, -Math.cos(a) * r, 0, 0]; }; k.face([p(j / 12, 0), p((j + 1) / 12, 0), p((j + 1) / 12, 1), p(j / 12, 1)], V3(1, 0, 0)); } return k.done(); }

// ---------- black iron: one strip sheet, painted across (V, 0.5 m), repeating along (U, 1 m)
const ROW = { bed: 0, chair: 0.46 / 0.5 };
const ironPaint = () => paint('sawIron', 128, 128, 0, (g, w, h) => {
  g.fillStyle = '#d9d6e2'; g.fillRect(0, 0, w, h); const R = rng(4), y = (m) => h - m / 0.5 * h;
  for (let i = 0; i < 16; i++) { const x = R() * w, Y = R() * h, l = 40 + R() * 60, t = 3 + R() * 6; g.fillStyle = i % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(70,56,110,0.13)'; wrapDraw(g, w, 0, () => { g.beginPath(); g.ellipse(x, Y, l / 2, t / 2, 0, 0, 7); g.fill(); }); }
  const band = (a, b, c) => { g.fillStyle = c; g.fillRect(0, y(b), w, y(a) - y(b)); };
  band(0.045, 0.082, '#ffffff'); band(0.34, 0.375, '#ffffff'); band(0.375, 0.45, 'rgba(40,30,70,0.6)'); band(0, 0.02, 'rgba(60,44,96,0.35)'); band(0.46, 0.5, '#ffffff');
});
const glossPaint = () => paint('sawGloss', 8, 64, 0, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000000'; g.fillRect(0, h * 0.11, w, h * 0.14); }); // no sheen down in the slot
const yellowPaint = () => paint('sawRail', 128, 64, 0, (g, w, h) => { // V: web up to 0.4, underside of the head to 0.58, its side to 0.72, running top above
  g.fillStyle = '#fff6ea'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, h, 0, h * 0.42); q.addColorStop(0, '#e2925c'); q.addColorStop(0.6, '#f8bc80'); q.addColorStop(1, '#dc8850'); g.fillStyle = q; g.fillRect(0, h * 0.42, w, h);
  g.fillStyle = '#ffffff'; g.fillRect(0, h * 0.24, w, h * 0.06); const R = rng(6); for (let i = 0; i < 7; i++) { const x = R() * w, l = 20 + R() * 40; g.fillStyle = i % 2 ? 'rgba(255,255,255,0.8)' : 'rgba(255,190,110,0.35)'; wrapDraw(g, w, 0, () => { g.beginPath(); g.ellipse(x, h * (0.08 + R() * 0.16), l / 2, 2.5, 0, 0, 7); g.fill(); }); }
});

// a profile pushed along Z: pts [x, y, v, brightness]; ends: close the first, the last end. Each side is a face of its own, so edges stay crisp
function bar(k, pts, z0, z1, mirror, ends) {
  const at = ([x, y, v, s], z) => [x * mirror, y, z, z, v, s], cx = pts.reduce((s, p) => s + p[0], 0) / pts.length * mirror, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (a[0] === b[0] && a[1] === b[1]) continue; const out = V3((a[1] - b[1]), (b[0] - a[0]) * mirror, 0); if (out.x * ((a[0] + b[0]) / 2 * mirror - cx) + out.y * ((a[1] + b[1]) / 2 - cy) < 0) out.negate(); k.face([at(a, z0), at(b, z0), at(b, z1), at(a, z1)], out); }
  k.face([[pts[0][0], z0], [pts[0][0], z1], [pts[pts.length - 1][0], z1], [pts[pts.length - 1][0], z0]].map(([x, z]) => [x * mirror, 0, z, z, 0.2 + x, 1.5]), V3(0, -1, 0));
  for (const [z, s, on] of [[z0, -1, ends[0]], [z1, 1, ends[1]]]) if (on) k.face(pts.map((p) => { const q = at(p, z); q[4] = 0.2; q[5] = 0.7; return q; }), V3(0, 0, s));
}
// a point given twice starts a new strip of the picture
const BED = [[HALF, 0, 0.06, 1.5], [HALF, 0.044, 0.07, 1.7], [HALF, 0.044, 0.12, 1.4], [HALF - 0.026, 0.07, 0.13, 1.4], [HALF - 0.026, 0.07, 0.17, 1.1], [SLOT + 0.022, 0.07, 0.68, 1], [SLOT, 0.052, 0.75, 1.2], [SLOT, 0, 0.88, 0.25]];
const RAIL = [[0.345, 0.07], [0.335, 0.118], [0.358, 0.132], [0.358, 0.147], [0.345, TOP], [0.255, TOP], [0.242, 0.147], [0.242, 0.132], [0.265, 0.118], [0.255, 0.07]], RV = [0.05, 0.4, 0.58, 0.72, 0.85, 0.85, 0.72, 0.58, 0.4, 0.05];
function rail(k, len, m) { // straight along the run; past each end it curls up round the wheel
  const Rr = 0.155, cy = TOP + Rr, path = []; for (let i = 4; i >= 0; i--) { const f = i / 4 * 1.75; path.push([-Rr * Math.sin(f), cy - Rr * Math.cos(f), -f]); } const n = path.length; for (let i = n - 1; i >= 0; i--) path.push([len - path[i][0], path[i][1], -path[i][2]]);
  let d = 0; const ring = path.map(([z, y, f], j) => { if (j) d += Math.hypot(z - path[j - 1][0], y - path[j - 1][1]); return RAIL.map(([x, h], i) => { const o = h - TOP, top = i === 4 || i === 5; return [x * m, y + o * Math.cos(f), z - o * Math.sin(f), d, RV[i], top ? 1.12 : 1]; }); });
  for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < RAIL.length - 1; i++) { const A = RAIL[i], B = RAIL[i + 1], f = (path[j][2] + path[j + 1][2]) / 2, nx = -(A[1] - B[1]), ny = A[0] - B[0], out = V3(-nx * m, -ny * Math.cos(f), ny * Math.sin(f)).negate(); k.face([ring[j][i], ring[j][i + 1], ring[j + 1][i + 1], ring[j + 1][i]], out); }
  for (let j = 0; j < ring.length - 1; j++) if (j !== n - 1) { const f = (path[j][2] + path[j + 1][2]) / 2, u = (q) => [q[0], q[1], q[2], q[3], 0.3, 1]; k.face([u(ring[j][0]), u(ring[j][RAIL.length - 1]), u(ring[j + 1][RAIL.length - 1]), u(ring[j + 1][0])], V3(0, -Math.cos(f), Math.sin(f))); } // its underside shows where it curls
  for (const [j, s] of [[0, -1], [ring.length - 1, 1]]) { const f = path[j][2]; for (const part of [[0, 1, 8, 9], [1, 2, 3, 4, 5, 6, 7, 8]]) k.face(part.map((i) => [...ring[j][i].slice(0, 3), 0, 0.85, 1.1]), V3(0, Math.sin(f) * s, Math.cos(f) * s)); }
}
function build(opts = {}) {
  const { len, yaw, q, mid } = frame(opts), m = new Model(), tr = m.node('track', mid.toArray()), full = len + 2 * REACH; tr.quaternion.copy(q);
  const black = iron(BLACK), dark = own('iron', black, ironPaint, (t) => { t.specularMap = glossPaint(); }), yellow = own('rail', enamel(YELLOW), yellowPaint), bed = skin(), rails = skin();
  for (const s of [1, -1]) {
    for (const { x, p, i, n } of spread(full, 1.05)) bar(bed, BED, x - p / 2 + 0.006, x + p / 2 - 0.006, s, [i === 0, i === n - 1]);
    for (const { x } of spread(len + 0.5, 0.5)) chair(bed, x, s);
    rail(rails, len, s);
  }
  const pit = skin(), Z = full / 2 - 0.012; // the dark of the slot, and the core behind the joints of the plates
  const lie = (x0, x1, y, k, v, up) => pit.face([[x0, y, -Z], [x1, y, -Z], [x1, y, Z], [x0, y, Z]].map((p) => [...p, p[2], v, k]), V3(0, up, 0));
  lie(-SLOT - 0.01, SLOT + 0.01, 0.012, 9, 0.8, 1); lie(-SLOT - 0.01, SLOT + 0.01, 0.004, 9, 0.8, -1); // above and below, where the blade comes through
  const CORE = [[0.412, 0], [0.412, 0.042], [0.39, 0.064], [SLOT + 0.022, 0.064], [SLOT + 0.008, 0.05], [SLOT + 0.008, 0]]; // a few millimetres inside the plates
  for (const s of [1, -1]) for (let i = 0; i < CORE.length - 1; i++) { const [a, b] = [CORE[i], CORE[i + 1]], q = (p, z) => [p[0] * s, p[1], z, z, 0.8, 0.3]; pit.face([q(a, -Z), q(b, -Z), q(b, Z), q(a, Z)], V3((b[1] - a[1]) * s, a[0] - b[0], 0)); }
  const hole = pit.done(), hn = hole.attributes.normal; for (let i = 0; i < hn.count; i++) hn.setXYZ(i, 0, -1, 0); // no light falls in: every face of it is shaded as if it looked down
  for (const s of [1, -1]) for (const e of [1, -1]) for (let i = 0; i < 3; i++) { const z = (z0) => len / 2 + e * (full / 2 - 0.06 - i * 0.24 - z0), y = 0.075; rails.face([[0.165, y, z(0)], [0.385, y, z(0.11)], [0.385, y, z(0.22)], [0.165, y, z(0.11)]].map(([a, b, c]) => [a * s, b, c, c, 0.8]), V3(0, 1, 0)); }
  m.add(bed.done(), dark, { in: tr, ao: false }); m.add(hole, dark, { in: tr, ao: false }); m.add(rails.done(0.9), yellow, { in: tr, p: [0, 0, -len / 2], ao: false });
  const mover = m.node('mover', [0, AXLE, 0], m.root, [0, yaw, 0]), spin = m.node('spin', [0, 0, 0], mover), bright = own('blade', steel(STEEL), bladePaint, (t) => { t.emissive.set(STEEL); t.emissiveIntensity = 0.5; t.emissiveMap = glowPaint(); t.reflectivity = 0.3; });
  m.add(bladeGeo(), bright, { in: spin, ao: false });
  m.add(streaks(), blur(), { in: spin, ao: false, shadow: false });
  const plate = skin();
  for (const s of [1, -1]) {
    const c = (r, i, x, v, b) => { const a = i / 6 * TAU; return [s * x, Math.sin(a) * r, Math.cos(a) * r, i * 0.5, v, b]; };
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, o = V3(0, Math.sin(a), Math.cos(a)), up = V3(s, 0, 0);
      plate.face([c(0.52, i, 0.04, 0.1, 0.8), c(0.52, i + 1, 0.04, 0.1, 0.8), c(0.52, i + 1, 0.075, 0.1, 0.9), c(0.52, i, 0.075, 0.1, 0.9)], o); plate.face([c(0.52, i, 0.075, 0.13, 1.35), c(0.52, i + 1, 0.075, 0.13, 1.35), c(0.49, i + 1, 0.095, 0.13, 1.35), c(0.49, i, 0.095, 0.13, 1.35)], o.addScaledVector(up, 1));
      plate.face([c(0.49, i, 0.095, 0.2, 1), c(0.49, i + 1, 0.095, 0.2, 1), c(0.22, i + 1, 0.095, 0.66, 0.6), c(0.22, i, 0.095, 0.66, 0.6)], up); }
    const R = [0, 0, -s * Math.PI / 2];
    m.add(lathe([[0.295, 0.09], [0.295, 0.112], [0.272, 0.13], [0.222, 0.136], [0.216, 0.168], [0.196, 0.184], [0.15, 0.19]], { seg: 20, fillet: 0, cos: 0.9 }), own('hub', enamel(RED), null, (t) => { t.emissiveIntensity = 0.26; t.reflectivity = 0.03; }), { in: spin, r: R, ao: false });
    const wheel = lathe([[0.13, 0.186], [0.178, 0.204], [0.178, 0.228], [0.14, 0.243], [0.138, 0.347], [0.12, 0.365], [0.07, 0.352], [0.06, 0.385], [0, 0.385]], { seg: 16, fillet: 0, cos: 0.85 }); const u = wheel.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.02, 0.98);
    m.add(wheel, bright, { in: spin, r: R, ao: false });
  }
  m.add(plate.done(), dark, { in: spin, ao: false });
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const a = (i / 3 + 1 / 6) * TAU, b = lathe([[0.044, 0], [0.036, 0.028], [0, 0.028]], { seg: 6, fillet: 0, cos: 0.95 }), u = b.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, 0.02, 0.98); m.add(b, bright, { in: spin, p: [s * 0.095, Math.sin(a) * 0.385, Math.cos(a) * 0.385], r: [0, 0, -s * Math.PI / 2], ao: false }); }
  return m.done({ ao: 0 });
}
// a rail chair: the cast block that grips the rail and is bolted to the bed
function chair(k, z, m) {
  const w = 0.085, b = 0.02, y0 = 0.07, y1 = 0.108, X = [0.2, 0.4], P = (x, y, zz, v, s) => [x * m, y, z + zz, zz, v, s], top = [[X[0] + b, -w + b], [X[1] - b, -w + b], [X[1] - b, w - b], [X[0] + b, w - b]], foot = [[X[0], -w], [X[1], -w], [X[1], w], [X[0], w]];
  k.face(top.map(([x, zz]) => P(x, y1, zz, 0.94, 1.25)), V3(0, 1, 0));
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, o = V3((foot[i][0] + foot[j][0]) / 2 - 0.3, 0, (foot[i][1] + foot[j][1]) / 2); o.x *= m; k.face([P(foot[i][0], y0, foot[i][1], 0.925, 0.75), P(foot[j][0], y0, foot[j][1], 0.925, 0.75), P(top[j][0], y1, top[j][1], 0.96, 1.5), P(top[i][0], y1, top[i][1], 0.96, 1.5)], o.normalize().add(V3(0, 0.6, 0))); }
}
// a shared metal with this piece's own painted surface
const mats = new Map();
function own(key, src, tex, tune) { if (mats.has(key)) return mats.get(key); const m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; if (tex) m.map = tex(); m.emissiveMap = m.emissiveMap && m.map; m.userData = { ...src.userData }; tune?.(m); mats.set(key, m); return m; }

export default {
  palette: [{ key: 'blade', label: 'Blade', design: '#d3dcec', shades: [] }, { key: 'hub', label: 'Hub', design: '#e8322f', shades: [] }, { key: 'rails', label: 'Rails', design: '#ffcf21', shades: [] }, { key: 'plates', label: 'Plates', design: '#3f4463', shades: [] }],
  id: 'saw', label: 'Buzz Saw', family: 'Hazards', size: [1.8, 1.2, 1.8], build,
  // the game's motion: ease from end to end, wait, come back; the blade never stops
  animate(g, t, opts = {}) {
    const { e, len } = frame(opts), T = Math.max(0.05, len / (opts.speed ?? 4)), P = opts.pause ?? 0.3, k = t % (2 * (T + P)), s = k < T ? k / T : k < T + P ? 1 : k < 2 * T + P ? 1 - (k - T - P) / T : 0, w = s * s * (3 - 2 * s);
    g.getObjectByName('mover').position.set(e.x * w, AXLE + e.y * w, e.z * w); g.getObjectByName('spin').rotation.x = -(t * 18) % TAU;
  },
  variants: [{ label: 'Normal, 6 m', opts: {} }, { label: 'Short, 2 m', opts: { offset: [0, 0, 2] } }, { label: 'Long, 14 m', opts: { offset: [0, 0, 14], speed: 6 } }, { label: 'Uphill', opts: { offset: [0, 2.5, 5] } }, { label: 'Straight up a wall', opts: { offset: [0, 4, 0] } }],
  hitbox: (opts = {}) => {
    const { len, yaw, q, mid } = frame(opts), r = new THREE.Euler().setFromQuaternion(q), side = V3(Math.cos(yaw), 0, -Math.sin(yaw)), b = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), side));
    return [{ type: 'box', size: [HALF * 2, TOP, len + 2 * REACH], pos: mid.toArray(), rot: [r.x, r.y, r.z], note: 'track: solid, low enough to walk over. The curled rail ends (to 0.34 m) and the wheels are walk-through' },
      { type: 'cylinder', size: [0.97, 0.16], pos: [-side.x * 0.08, AXLE, -side.z * 0.08], rot: [b.x, b.y, b.z], hurts: true, note: 'blade: moves with the "mover" node' }];
  },
  notes: 'A thin ground blade with twelve hooked teeth, bolted between two black hexagonal plates with a red hub. It rides on two small steel wheels, like a train axle, along yellow rails that curl up at each end, and hangs through a slot between black plates that repeat with the length. The track can run any length or direction and is safe to walk over; the blade hurts.',
};
