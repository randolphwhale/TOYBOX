// Toy Box Portal: a giant toy chest you walk into. Moving nodes: 'lid' (hinge at the back; rotation.x = 0 is shut, OPEN is open),
// 'strap' (follows the lid, posed by animate), 'swirl' (the painted whirl) and 'swirl2' (sculpted arms and stars), both turn about z.
import { Model, THREE, M, C, V3, TAU, clamp, mix, sstep, smooth, rng, rbox, ball, lathe, tube, extrude, pillow, starPts, heartPts, roundPath, skinGrid, turnUV, warp, paint, picture } from '../worldkit.js';

const HX = 1.5, HZ = 1.2, RC = 0.44;            // plan of the body wall (half sizes, corner radius)
const FLOOR = 0.2, WALL = 0.24, TOP = 3.0;      // floor height, wall thickness, top of the painted wall
const DW = 1.0, SPRING = 1.5, RISE = 0.95, SQ = 2.7; // doorway: half width, where the arch starts, its rise, its squareness
const RIMY = 3.24, HINGE = [0, 3.25, -1.38], LC = 1.38, OPEN = -1.36;
const BACK = -0.3;                               // where the room ends
const BOARD = 0.7;                               // height of one painted board

// ---- plan outline: columns round the body, seen from above, front first, running to the right
function plan(front = [-1, 1].map((k) => k * (HX - RC)), n = 5, side = 2, back = 3) {
  const o = [], put = (x, z, nx, nz, yb = -9) => { const l = o[o.length - 1]; o.push({ x, z, nx, nz, yb, s: l ? l.s + Math.hypot(x - l.x, z - l.z) : 0 }); };
  const corner = (cx, cz, a0) => { for (let i = 0; i <= n; i++) { const a = a0 - i / n * Math.PI / 2; put(cx + Math.cos(a) * RC, cz + Math.sin(a) * RC, Math.cos(a), Math.sin(a)); } };
  for (const f of front) Array.isArray(f) ? put(f[0], HZ, 0, 1, f[1]) : put(f, HZ, 0, 1);
  corner(HX - RC, HZ - RC, Math.PI / 2); for (let i = 1; i < side; i++) put(HX, mix(HZ - RC, RC - HZ, i / side), 1, 0);
  corner(HX - RC, RC - HZ, 0); for (let i = 1; i < back; i++) put(mix(HX - RC, RC - HX, i / back), -HZ, 0, -1);
  corner(RC - HX, RC - HZ, -Math.PI / 2); for (let i = 1; i < side; i++) put(-HX, mix(RC - HZ, HZ - RC, i / side), -1, 0);
  corner(RC - HX, HZ - RC, -Math.PI); return o;
}
// another coat of the same paint: l lighter or darker, just as saturated, the lighter one leaning to yellow (or to cyan for blues)
const coat = (c, l) => { const o = new THREE.Color(c), h = {}; o.getHSL(h, THREE.SRGBColorSpace); const to = h.h > 0.45 && h.h < 0.85 ? 0.52 : 0.15; return o.setHSL(h.h > 0.85 ? h.h : mix(h.h, to, clamp(l * 2.2, 0, 1)), h.s, clamp(h.l + l, 0.1, 0.86), THREE.SRGBColorSpace).getHex(); };
const bulge = (y) => 0.1 * Math.sin(clamp((y - 0.05) / 3) * Math.PI);
const archY = (x, hw = DW, rise = RISE) => SPRING + rise * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / hw, SQ)), 1 / SQ);

// skin over plan columns x heights; off(y) pushes it outward along the wall normal
function wall(cols, ys, off, { flip = false, cos = 0.3 } = {}) {
  const pos = [], uv = [], idx = [], n = cols.length, at = (i, j) => { const c = cols[i], y = Math.max(ys[j], c.yb), o = off(y, ys[j]); return [c.x + c.nx * o, y, c.z + c.nz * o, c.s]; };
  for (let j = 0; j < ys.length; j++) for (let i = 0; i < n; i++) { const p = at(i, j); pos.push(p[0], p[1], p[2]); uv.push(p[1], p[3]); }
  const P = (k) => V3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]), tri = (a, b, c) => { const A = P(a); if (P(b).sub(A).cross(P(c).sub(A)).lengthSq() > 1e-9) flip ? idx.push(a, c, b) : idx.push(a, b, c); };
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; tri(a, b, d); tri(a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, cos);
}
// rounded moulding that runs right round the box: o0..o1 outward, y0..y1
function band(o0, o1, y0, y1, r = 0.06) {
  const sec = roundPath([[o0, y0, 0.01], [o1, y0, r], [o1, y1, r], [o0, y1, r * 0.7]], r, 1), k = sec.length, cols = plan(undefined, 6, 1, 1), n = cols.length;
  return turnUV(skinGrid(n, k, (u, v) => { const c = cols[Math.round(u * n) % n], q = sec[Math.round(v * k) % k]; return V3(c.x + c.nx * q[0], q[1], c.z + c.nz * q[0]); }));
}
const flatPlan = (off, y) => { const c = plan(undefined, 4, 1, 1), s = new THREE.Shape(c.map((p) => new THREE.Vector2(p.x + p.nx * off, -(p.z + p.nz * off)))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; };

// ---- the domed lid: shrink the plan to its middle while it rises
const domeH = (r, h) => h * Math.pow(Math.max(0, 1 - Math.pow(r, 2.8)), 0.62);
function dome(off, y0, h, inside) {
  const cols = plan(undefined, inside ? 4 : 5, 2, 3), n = cols.length, R = inside ? [1, 0.95, 0.82, 0.55, 0.12] : [1, 0.98, 0.92, 0.8, 0.62, 0.4, 0.12];
  const g = skinGrid(n, R.length - 1, (u, v) => { const c = cols[Math.round(u * n) % n], r = R[Math.round(v * (R.length - 1))]; return V3((c.x + c.nx * off) * r, y0 + domeH(r, h), (c.z + c.nz * off) * r); }, { capB: true });
  const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getZ(i), p.getX(i));
  if (inside) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } smooth(g); } return g;
}
const gauge = (x, z, off) => { let a = 0, b = 1.2; const inn = (k) => { const X = Math.abs(x) / k, Z = Math.abs(z) / k, hx = HX + off, hz = HZ + off, r = RC + off; return X <= hx && Z <= hz && !(X > hx - r && Z > hz - r && Math.hypot(X - hx + r, Z - hz + r) > r); }; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; inn(m) ? b = m : a = m; } return b; };

// ---- brass corner cap: a rounded shield wrapped round a corner. top: hangs from the rim, else stands on the ground
function cornerCap(k, top) {
  const nu = 8, ys = [0, 0.05, 0.5, 0.9, 1], cx = (HX - RC), cz = (HZ - RC), ax = [1, 1, -1, -1][k], az = [1, -1, -1, 1][k], L = 0.17, arc = RC * Math.PI / 2, tot = arc + 2 * L;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < ys.length; j++) for (let i = 0; i <= nu; i++) {
    const e = [0, 0.06, 0.22, 0.36, 0.5, 0.64, 0.78, 0.94, 1][i], q = e * 2 - 1, h = 0.4 + 0.24 * Math.pow(1 - q * q, 0.8), v = ys[j]; let s = e * tot, x, z, nx, nz;
    if (s < L) { x = cx - (L - s); z = cz + RC; nx = 0; nz = 1; } else if (s > L + arc) { x = cx + RC; z = cz - (s - L - arc); nx = 1; nz = 0; } else { const a = Math.PI / 2 - (s - L) / RC; nx = Math.cos(a); nz = Math.sin(a); x = cx + nx * RC; z = cz + nz * RC; }
    const y = top ? TOP - 0.06 - v * h : v * h, edge = i === 0 || i === nu || j === ys.length - 1, o = (edge ? -0.06 : 0.055) + bulge(y) + (top ? 0 : 0.1 * (1 - sstep(0.2, 0.4, y)));
    pos.push(ax * (x + nx * o), y, az * (z + nz * o)); uv.push(s, y);
  }
  const w = nu + 1, f = (ax * az > 0) !== top; for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; f ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return smooth(g, 0.35);
}

// quiet brushed paint over wood: broad soft streaks along V, nearly white, so any colour stays clean. 1 x 2 m
const grain = () => paint('hubgrain', 128, 256, [1, 2], (g, w, h) => {
  g.fillStyle = '#fbf8f2'; g.fillRect(0, 0, w, h); const R = rng(31); g.lineCap = 'round';
  for (let i = 0; i < 20; i++) { const x = R() * w, a = R() * 6.28, k = 2 + R() * 4; g.strokeStyle = R() < 0.55 ? `rgba(120,80,90,${0.04 + R() * 0.06})` : 'rgba(255,255,255,0.5)'; g.lineWidth = 2 + R() * 6;
    for (const o of [-w, 0, w]) { g.beginPath(); for (let y = 0; y <= h; y += 16) { const X = x + o + Math.sin(y / h * TAU + a) * k; y ? g.lineTo(X, y) : g.moveTo(X, y); } g.stroke(); } }
});

// ---- the painted whirl: soft two-tone spiral that melts into the colour of the wall behind it
const whirl = (edge, lite) => picture('hubwhirl' + edge + lite, 256, 256, (g, w) => {
  const im = g.createImageData(w, w), E = new THREE.Color(edge), A = new THREE.Color(lite), Y = new THREE.Color(0xfff0b8), W = new THREE.Color(0xffffff), c = new THREE.Color();
  const S = [E, A, Y, W].map((q) => { const h = q.getHex(); return [h >> 16 & 255, h >> 8 & 255, h & 255]; });
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const X = (x + 0.5) / w * 2 - 1, Yy = (y + 0.5) / w * 2 - 1, r = Math.hypot(X, Yy), a = Math.atan2(Yy, X), i = (y * w + x) * 4;
    const arm = sstep(-0.25, 0.35, Math.sin(3 * a + 7.5 * Math.pow(r, 0.7))), fade = 1 - sstep(0.62, 0.98, r), core = 1 - sstep(0.1, 0.62, r), hot = 1 - sstep(0.05, 0.3, r);
    for (let k = 0; k < 3; k++) { let q = mix(S[0][k], S[1][k], fade * (0.84 + 0.16 * arm)); q = mix(q, S[2][k], core * (0.6 + 0.4 * arm)); im.data[i + k] = mix(q, S[3][k], hot); } im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
});

const strapA = [0.34, RIMY - 0.02], strapB = [0.02, 1.62]; // [z, y] on the rim; [y, z] in lid space
function poseStrap(g) {
  const lid = g.getObjectByName('lid'), st = g.getObjectByName('strap'); if (!lid || !st) return;
  const a = lid.rotation.x, y = HINGE[1] + strapB[0] * Math.cos(a) - strapB[1] * Math.sin(a), z = HINGE[2] + strapB[0] * Math.sin(a) + strapB[1] * Math.cos(a), dy = y - strapA[1], dz = z - strapA[0];
  st.rotation.x = Math.atan2(dz, dy); st.scale.y = Math.hypot(dy, dz); // built 1 m long, straight up
}

export default {
  id: 'hub_portal', label: 'Toy Box Portal', family: 'Level flow', size: [3.2, 3.52, 2.6],
  build(opts = {}) {
    const m = new Model(), col = opts.color ?? 0x3ddc6a;
    const wood = M(0xffffff, { tex: grain() }), brass = M(C.gold, { kind: 'metal', reflect: 0.45 }), toy = M(0xffffff, { tex: 'paint', kind: 'gloss', reflect: 0.025 });
    const HONEY = 0xffc068, PALE = 0xffdf9e, lite = coat(col, 0.06), deep = 0x5a3fc0, lid = m.node('lid', HINGE, m.root, [opts.shut ? 0 : OPEN, 0, 0]);

    // body: four fat painted boards wrapped round the corners, with a doorway cut out of the front
    const hw = DW + 0.09, xs = [-1, -0.97, -0.88, -0.7, -0.4, 0, 0.4, 0.7, 0.88, 0.97, 1].map((k) => [k * hw, archY(k * hw, hw, RISE + 0.09)]);
    const cols = plan([-hw, ...xs, hw]), ys = [], y0 = 0.2;
    for (let b = 0; b < 4; b++) { const a = y0 + b * BOARD; ys.push(a, a + 0.035, a + BOARD - 0.035); } ys.push(y0 + 4 * BOARD);
    const groove = (y, row) => { const k = ((row - y0) / BOARD) % 1; return bulge(y) - (k < 0.01 || k > 0.99 ? 0.05 : 0); };
    const band2 = coat(col, 0.07); // the boards are painted in two alternating tones
    const striped = (g) => { g = g.toNonIndexed(); const P = g.attributes.position, c = new Float32Array(P.count * 3), A = new THREE.Color(coat(col, -0.06)), B = new THREE.Color(band2);
      for (let i = 0; i < P.count; i += 3) { const y = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, q = Math.floor((y - y0) / BOARD) % 2 ? B : A; for (let k = 0; k < 3; k++) { const f = ((P.getY(i + k) - y0) / BOARD + 9) % 1, e = f < 0.01 || f > 0.99 ? 0.62 : 1; c.set([q.r * e, q.g * e, q.b * e], (i + k) * 3); } }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    m.add(striped(wall(cols, ys, groove, { cos: 0.62 })), wood, { tone: 0xffffff });
    m.add(wall(plan(), [2.6, TOP + 0.05], () => -WALL, { flip: true }), wood, { tone: HONEY });
    // skirting and rim in honey wood
    m.add(band(-0.1, 0.1, 0, 0.26, 0.07), wood, { tone: HONEY }); m.add(band(-WALL - 0.04, 0.12, TOP - 0.08, RIMY, 0.09), wood, { tone: HONEY });
    m.add(flatPlan(0, FLOOR + 0.062), wood, { tone: PALE });

    // doorway arch: one bent piece of pale wood as deep as the wall
    const arch = (e, r) => { const o = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI, c = Math.cos(a), s = Math.sin(a); o.push([Math.sign(c) * Math.pow(Math.abs(c), 2 / SQ) * (DW + e), SPRING + Math.pow(s, 2 / SQ) * (RISE + r), 0]); } return o; };
    const outer = arch(0.22, 0.22), inner = arch(0, 0).reverse();
    m.add(warp(extrude([[1.22, 0.1, 0], ...outer, [-1.22, 0.1, 0], [-1, 0.1, 0], ...inner, [1, 0.1, 0]], 0.44, { bevel: 0.055, bseg: 2 }), (v) => { v.z += bulge(v.y) + HZ - 0.08; }, 0.55), wood, { tone: PALE });

    // inside: a glowing violet room, brighter towards the whirl
    const glow = M(0xffffff, { tex: whirl(deep, lite), kind: 'glow' }), near = new THREE.Color(0x35267e), far = new THREE.Color(deep);
    const flat = (g, tone, fade) => { const n = g.attributes.position.count, P = g.attributes.position, c = new Float32Array(n * 3), t = new THREE.Color(tone), q = new THREE.Color(); for (let i = 0; i < n; i++) { q.copy(t); if (fade) q.lerpColors(far, near, sstep(BACK, 1.1, P.getZ(i))); c.set([q.r, q.g, q.b], i * 3); g.attributes.uv.setXY(i, 0.5, 0.5); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    const gl = { ao: false, shadow: false };
    m.add(flat(wall(cols, [FLOOR, 1.4, 2.7], () => -WALL, { flip: true }), 0, true), glow, gl);
    const ceil = flatPlan(-WALL, 0); ceil.rotateX(Math.PI); m.add(flat(ceil, 0x463199), glow, { ...gl, p: [0, 2.68, 0] });
    // the back of the room stands well forward, so the whirl shows under the arch from the high game camera
    m.add(flat(new THREE.PlaneGeometry(2.7, 2.6), deep), glow, { ...gl, p: [0, 1.4, BACK] });
    const sw = m.node('swirl', [0, 1.34, BACK + 0.03]), sw2 = m.node('swirl2', [0, 1.34, BACK + 0.1]);
    if (!opts.shut) m.add(new THREE.CircleGeometry(1.14, 36), glow, { in: sw, ...gl });
    if (!opts.shut) for (let k = 0; k < 3; k++) { const pts = Array.from({ length: 9 }, (_, i) => { const t = i / 8, a = k / 3 * TAU + t * 3.6, r = 0.16 + t * 0.72; return [Math.cos(a) * r, Math.sin(a) * r, 0.1 * (1 - t)]; });
      m.add(flat(tube(pts, (v) => 0.075 * Math.pow(Math.sin(Math.PI * (0.12 + v * 0.88)), 0.8) + 0.004, 0.02, { seg: 4, rings: 14, up: V3(0, 0, 1) }), 0xffffff), glow, { in: sw2, ...gl });
      const a = k / 3 * TAU + 4.4; m.add(flat(extrude(starPts(0.14, 0.075), 0.07, { bevel: 0.02, round: 0, bseg: 1 }), 0xffe05a), glow, { in: sw2, ...gl, p: [Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.14], r: [0, 0, a] }); }

    // welcome ramp: a rounded wooden tongue with a red runner and arrows
    const tongue = (w, z1) => { const g = extrude([[-w, -z1, w * 0.55], [w, -z1, w * 0.55], [w, -1.15, 0.01], [-w, -1.15, 0.01]], 0.2, { bevel: 0.045, steps: 4, bseg: 1 }); g.rotateX(-Math.PI / 2); return g; };
    const rampY = (z) => mix(0.27, 0.07, clamp((z - 1.25) / 1.05));
    const lay = (g, top) => warp(g, (v) => { v.y = v.y > 0.02 ? rampY(v.z) + top - (0.1 - v.y) : v.y > -0.02 ? v.y : 0; }, 0.6);
    m.add(lay(tongue(0.98, 2.42), 0), wood, { tone: PALE });
    m.add(lay(tongue(0.74, 2.24), 0.03), toy, { tone: C.red });
    for (const z of [1.62, 1.95]) { const g = extrude([[-0.34, -0.15], [0, 0.07], [0.34, -0.15], [0.34, 0.03], [0, 0.25], [-0.34, 0.03]], 0.2, { bevel: 0.02, bseg: 1, round: 0 }); g.rotateX(-Math.PI / 2); g.translate(0, 0, z); m.add(lay(g, 0.052), toy, { tone: C.yellow }); }

    // brass: corner caps with a stud, lock plate with a heart keyhole, hinges
    for (let k = 0; k < 4; k++) for (const top of [true, false]) { m.add(cornerCap(k, top), brass);
      const ax = [1, 1, -1, -1][k], az = [1, -1, -1, 1][k], y = top ? 2.66 : 0.4, o = RC * Math.SQRT1_2 + (bulge(y) + 0.055) * Math.SQRT1_2; m.add(ball(0.08, 6, 4), brass, { p: [ax * (HX - RC + o), y, az * (HZ - RC + o)] }); }
    const plate = [[-0.27, 0.2, 0.08], [-0.27, -0.1, 0.12], [0, -0.3, 0.12], [0.27, -0.1, 0.12], [0.27, 0.2, 0.08]];
    m.add(extrude(plate, 0.1, { bevel: 0.035, bseg: 1 }), brass, { p: [0, 3.0, HZ + 0.14] });
    m.add(extrude(heartPts(0.24, 20), 0.05, { bevel: 0.012, bseg: 1, round: 0 }), toy, { p: [0, 3.0, HZ + 0.185], tone: 0x7a2b3c });

    // the lid
    m.add(band(-WALL - 0.02, 0.12, -0.02, 0.26, 0.07), wood, { in: lid, p: [0, 0, LC], tone: HONEY });
    m.add(dome(-0.02, 0.2, 0.64), wood, { in: lid, p: [0, 0, LC], tone: lite });
    m.add(dome(-WALL + 0.02, 0.1, 0.52, true), wood, { in: lid, p: [0, 0, LC], tone: 0xffe7b0 });
    m.add(extrude(starPts(0.62, 0.35), 0.08, { bevel: 0.03, round: 0.09, bseg: 1, steps: 2 }), wood, { in: lid, p: [0, 0.59, LC], r: [Math.PI / 2, 0, 0], tone: coat(col, 0.07) });
    for (const x of [-0.92, 0.92]) {
      const pts = []; for (let i = 0; i <= 10; i++) { const z = -Math.cos(i / 10 * Math.PI) * 1.178; pts.push([x, 0.2 + domeH(gauge(x, z, -0.02), 0.64) + 0.012, z + LC]); }
      m.add(tube(pts, 0.12, 0.04, { seg: 8, rings: 10, square: 5 }), brass, { in: lid });
      m.add(rbox(0.24, 0.2, 0.07, 0.03, { seg: 1 }), brass, { in: lid, p: [x, 0.03, 0.03] });
      m.add(rbox(0.24, 0.42, 0.09, 0.035, { seg: 1 }), brass, { p: [x, 2.78, -HZ - 0.125] });
      const pin = lathe([[0, -0.19], [0.075, -0.19], [0.075, 0.19], [0, 0.19]], { seg: 10, fillet: 0.03, steps: 1 }); pin.rotateZ(Math.PI / 2); m.add(pin, brass, { p: [x, HINGE[1] - 0.02, HINGE[2] + 0.0] });
    }
    m.add(extrude([[-0.15, 0.1, 0.05], [-0.15, -0.16, 0.13], [0.15, -0.16, 0.13], [0.15, 0.1, 0.05]], 0.08, { bevel: 0.03 }), brass, { in: lid, p: [0, 0.14, LC + HZ + 0.14] });

    if (opts.shut) { // nothing packed yet: lid down, the doorway closed by a little door
      const d = extrude([[1.03, 0.24, 0], ...arch(0.03, 0.03), [-1.03, 0.24, 0]], 0.14, { bevel: 0.03, bseg: 1 }), dz = HZ + 0.05;
      m.add(warp(d, (v) => { v.z += bulge(v.y) + dz; }, 0.55), wood, { tone: band2 });
      m.add(extrude(heartPts(0.62, 24), 0.1, { bevel: 0.03, bseg: 1, round: 0 }), wood, { p: [0, 1.62, dz + 0.18], tone: PALE });
      for (const y of [0.62, 1.12]) m.add(rbox(1.94, 0.17, 0.1, 0.04), wood, { p: [0, y, dz + bulge(y + 0.08) + 0.07], tone: PALE });
      m.add(ball(0.12, 12, 8), brass, { p: [0.72, 1.6, dz + 0.24] }); return m.done({ ao: 0.5 });
    }

    // red straps that hold the lid
    const st = m.node('strap', [0, strapA[1], strapA[0]]);
    for (const s of [-1, 1]) {
      m.add(tube([[s * 1.5, 0, 0], [s * 1.5, 0.3, 0.05], [s * 1.5, 0.65, 0.05], [s * 1.5, 1, 0]], 0.045, 0.085, { seg: 8, rings: 6, up: V3(0, 0, 1), square: 4 }), toy, { in: st, tone: C.red, ao: false });
      m.add(rbox(0.12, 0.12, 0.26, 0.04, { seg: 1 }), brass, { p: [s * 1.5, RIMY - 0.04, strapA[0]] });
      m.add(rbox(0.12, 0.1, 0.26, 0.04, { seg: 1 }), brass, { in: lid, p: [s * 1.5, -0.05, strapB[1]] });
    }

    // toys on a soft cushion
    m.add(pillow(2.5, 0.32, 1.9, 0.14, 0.08, 4), wood, { p: [0, 2.7, 0], tone: 0x8f6be0 });
    const T = (g, o) => m.add(g, toy, o);
    const bx = [-0.78, 3.34, 0.22]; for (let i = 0; i < 6; i++) T(new THREE.SphereGeometry(0.52, 4, 8, i / 6 * TAU, TAU / 6), { p: bx, r: [0.75, 0.2, 0.5], tone: [0xffffff, 0x2f8df0, 0xffffff, 0xff5145, 0xffffff, 0xffc928][i] });
    { const q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.75, 0.2, 0.5, 'YXZ')), v = V3(0, 0.5, 0).applyMatrix4(q); T(ball(0.13, 10, 6, 1, 0.4, 1), { p: [bx[0] + v.x, bx[1] + v.y, bx[2] + v.z], r: [0.75, 0.2, 0.5], tone: 0x2f8df0 }); }
    T(extrude(starPts(0.72, 0.4), 0.34, { bevel: 0.1, round: 0.17, bseg: 2, steps: 3 }), { p: [0.05, 3.66, -0.52], r: [-0.16, 0.12, 0.2], tone: 0xffd22e, ao: false, shade: 1.3 });
    { const p = [0.86, 2.98, -0.12], r = [0.12, -0.5, -0.2]; T(rbox(0.78, 0.78, 0.78, 0.1), { p, r, tone: 0xff5145 });
      const M4 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r, 'YXZ')).setPosition(...p), on = (g, tone, z, turn) => { g.translate(0, 0, z); if (turn === 'up') g.rotateX(-Math.PI / 2); if (turn === 'right') g.rotateY(Math.PI / 2); g.translate(0, 0.39, 0); g.applyMatrix4(M4); T(g, { tone }); };
      for (const [f, em, c] of [['front', heartPts(0.4, 16), 0xff5145], ['up', starPts(0.23, 0.13), 0x2f8df0], ['right', starPts(0.23, 0.13), 0xffc928]]) { on(new THREE.ShapeGeometry(new THREE.Shape(roundPath([[-0.27, -0.27], [0.27, -0.27], [0.27, 0.27], [-0.27, 0.27]], 0.08, 2).map((q) => new THREE.Vector2(...q)))), 0xfff2d6, 0.393, f); on(extrude(em, 0.05, { bevel: 0.015, bseg: 1, round: 0, steps: 1 }), c, 0.4, f); } }
    { const g = lathe([[0, 0], [0.05, 0.02, 0.02], [0.1, 0.16], [0.4, 0.42, 0.06], [0.42, 0.52, 0.06], [0.16, 0.68], [0.07, 0.74], [0.07, 0.96, 0.02], [0, 0.98]], { seg: 16, fillet: 0.04, steps: 1 }); const o = { p: [0.12, 2.92, 0.52], r: [0.3, 0, -0.32] }; T(g, { ...o, tone: 0xb46bf0 }); T(lathe([[0.36, 0.42], [0.45, 0.42], [0.45, 0.53], [0.36, 0.53]], { seg: 16, fillet: 0.03, steps: 1 }), { ...o, tone: 0xffc928 }); const kn = ball(0.095, 10, 6); kn.translate(0, 0.98, 0); T(kn, { ...o, tone: 0xff5145 }); }
    const g = m.done({ ao: 0.5 }); poseStrap(g); return g;
  },
  animate(g, t, opts = {}) {
    const l = g.getObjectByName('lid'), a = g.getObjectByName('swirl'), b = g.getObjectByName('swirl2');
    if (l) l.rotation.x = opts.shut ? 0 : OPEN + Math.sin(t * 2.2) * 0.04; poseStrap(g);
    if (a) a.rotation.z = -t * 0.9; if (b) { b.rotation.z = -t * 1.5; b.scale.setScalar(1 + Math.sin(t * 2.6) * 0.04); }
  },
  variants: [{ label: 'Sky blue box', opts: { color: 0x3aa0f5 } }, { label: 'Tangerine box', opts: { color: 0xff8a2a } }, { label: 'Shut (no level inside yet)', opts: { shut: true } }],
  hitbox: (opts = {}) => [
    { type: 'box', size: [3.2, 0.26, 2.6], pos: [0, 0, 0], note: 'floor' },
    { type: 'box', size: [0.6, 2.85, 2.6], pos: [-1.3, 0.24, 0], note: 'left wall' }, { type: 'box', size: [0.6, 2.85, 2.6], pos: [1.3, 0.24, 0], note: 'right wall' },
    { type: 'box', size: [2, 2.3, 1], pos: [0, 0.24, -0.8], note: 'back wall' }, { type: 'box', size: [3.2, 0.78, 2.6], pos: [0, 2.46, 0], note: 'top, stand on it' },
    { type: 'box', size: [1.96, 0.1, 1.2], pos: [0, 0.07, 1.8], rot: [0.19, 0, 0], note: 'ramp' },
    ...(opts.shut ? [{ type: 'box', size: [3.2, 0.72, 2.6], pos: [0, 3.24, 0], note: 'shut lid' }, { type: 'box', size: [2, 2.3, 0.3], pos: [0, 0.24, 1.2], note: 'shut door' }]
      : [{ type: 'box', size: [3.2, 0.72, 2.66], pos: [0, 4.6, -1.09], rot: [OPEN, 0, 0], note: 'open lid' }, { type: 'sphere', size: [0.52], pos: [-0.78, 3.34, 0.22], note: 'ball' },
        { type: 'box', size: [0.78, 0.78, 0.78], pos: [0.86, 2.98, -0.12], rot: [0, -0.5, 0], note: 'block' }]),
  ],
  notes: 'A giant painted toy chest with its mouth open: walk up the red tongue, through the arch and into the whirl. The lid rocks gently on its brass hinges, the red straps follow it, and the whirl and its stars turn; the whirl takes the colour of the box. Walls, rim, lid, ball and block are solid, the doorway is 2 m wide and 2.2 m high, and a shut version is included for a box with no level yet.',
};
