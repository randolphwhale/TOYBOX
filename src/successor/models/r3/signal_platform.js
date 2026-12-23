import { Model, THREE, M, lathe, paint, css, smooth, metreUV, clamp, mix, sstep, spread, TAU } from '../worldkit.js';
// Third round: a signal box that hovers. A purple beam frame holds four deck plates between metal corner sockets; light seams join the
// sockets to a hexagonal shutter. OFF: shutter shut, lamps sunk, every light dull. ON: shutter open, lamps up, lights running.
const CHANNEL = 0xff4d4d, BODY = 0xa65ff2, BEAM = 0xc2a4e4, STEEL = 0xd6d2f2, DARK = 0x4a3a86, GEAR = 0x7f7aa6;
const RISE = 0.17, CUT = 0.28, IN = 0.3, PAD = 0.8, HOLE = 0.665, CELL = 0.4;
const dims = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };

// ------------------------------------------------------------------ painted surfaces
// purple enamel: broad diagonal sheen, a little unevenness. 2 m
const bands = (g, w, h, list, slant) => { for (const [x, k, c, a] of list) for (const o of [-w, 0, w, w * 2]) { const q = g.createLinearGradient(x + o, 0, x + o + k, 0); q.addColorStop(0, css(c, 0)); q.addColorStop(0.35, css(c, a)); q.addColorStop(0.65, css(c, a)); q.addColorStop(1, css(c, 0)); g.save(); g.transform(1, 0, slant ? -w / h : 0, 1, 0, 0); g.fillStyle = q; g.fillRect(x + o, 0, k, h); g.restore(); } };
const enamel = () => paint('sigEnamel', 128, 128, 2, (g, w, h) => { g.fillStyle = '#e4def2'; g.fillRect(0, 0, w, h); bands(g, w, h, [[4, 44, '#ffffff', 0.95], [52, 14, '#ffffff', 0.8], [78, 40, '#b9a6e0', 0.7]], true); });
// turned metal: upright light and dark bands, like a polished cylinder. 1 m
const turned = () => paint('sigTurned', 128, 64, 1, (g, w, h) => { g.fillStyle = '#dcdcee'; g.fillRect(0, 0, w, h); bands(g, w, h, [[2, 30, '#ffffff', 1], [30, 26, '#8f86bd', 0.75], [62, 16, '#ffffff', 0.9], [84, 38, '#a49cc9', 0.65]], false); });
// A channel close to the purple body moves away from it: violet-magenta when lit, dark plum when not, so its lights never vanish into the deck.
const SRGB = THREE.SRGBColorSpace, hsl = (c) => new THREE.Color(c).getHSL({}, SRGB);
const nearBody = (h) => 1 - sstep(0.03, 0.09, Math.abs(h - hsl(BODY).h));
function litColor(color) { const c = new THREE.Color(color), a = hsl(color), n = nearBody(a.h); if (a.s > 0.05) c.setHSL(a.h, Math.max(a.s, 0.72), mix(a.l, 0.53, 0.7), SRGB); else c.multiply(new THREE.Color(0xc6bce2)); return c.lerp(new THREE.Color(0xd617f5), n); } // a white channel glows pale lilac-grey round its white core
// The travelling pulse is hotter, not whiter: its hue leans to the nearest bright one (red to orange, blue to cyan) and it is only a little lighter.
function pulseColor(c) { const a = hsl(c), h = a.h * 360, to = h > 330 ? 420 : h < 150 ? 60 : h < 240 ? 180 : 300, by = clamp((to - h) * 0.75, -32, 32); return a.s < 0.5 ? new THREE.Color(0xffffff) : new THREE.Color().setHSL(((h + by) / 360) % 1, 1, a.l + 0.05 + 0.17 * (1 - Math.abs(by) / 32), SRGB); }
function unlit(color) { const c = new THREE.Color(color), n = nearBody(hsl(color).h); return c.lerp(new THREE.Color(0x4a0f60), 0.3).lerp(new THREE.Color(0x6e2478), n); }
const offGlass = (color) => { const c = unlit(color), a = hsl(c); return c.setHSL(a.h, Math.min(1, a.s * 1.25), a.l * 0.88, SRGB); };
// The shutter is paint, not a lamp: a deep, dull version of the channel colour, well below the lit one.
const shutterPaint = (color) => { const c = unlit(color), a = hsl(c); return c.setHSL(a.h, Math.min(1, a.s * 1.1), a.l * 0.7, SRGB).getHex(); };
// The lights are one small picture per channel colour and state: [skirt cells | seam cells | round lenses (u = from the centre out)].
function lightTex(color, state) { // state: 'off' or the lit cell 0..2
  return paint(`sigLight${color}:${state}`, 128, 128, 1, (g, w) => {
    const on = state !== 'off', c = on ? litColor(color) : offGlass(color), to = (h, k) => css(c.clone().lerp(new THREE.Color(h), k).getHex());
    // off: dark glass with a thin glint. on: solid channel colour, a paler pulse travelling along it, white only in the middle of a lens
    const deep = to(0x2a0f4a, on ? 0.2 : 0.65), full = to(0x2a0f4a, on ? 0 : 0.15), pale = pulseColor(c), hot = to(0xffffff, 0.92), glint = to(0xf0d8f0, 0.1);
    const cells = (y, h, off) => { const q = g.createLinearGradient(0, y, 0, y + h); for (const [t, k] of on ? [[0, full], [0.7, full], [1, deep]] : off) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, y, w, h);
      if (on) for (const o of [-w, 0, w]) { const x = (state + 0.5) * w / 3 + o, r = w * 0.115, L = g.createLinearGradient(x - r, 0, x + r, 0); for (const [t, a] of [[0, 0], [0.35, 1], [0.65, 1], [1, 0]]) L.addColorStop(t, css(pale, a)); g.fillStyle = L; g.fillRect(x - r, y, r * 2, h); } };
    cells(0, 32, [[0, full], [0.16, full], [0.19, glint], [0.22, glint], [0.25, full], [0.6, full], [1, deep]]); cells(32, 32, [[0, full], [0.6, full], [1, deep]]);
    const q = g.createLinearGradient(0, 0, w, 0); for (const [t, k] of on ? [[0, hot], [0.2, hot], [0.48, full], [0.8, full], [1, to(0x2a0f4a, 0.55)]] : [[0, full], [0.5, full], [1, deep]]) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, 64, w, 64);
  });
}
const lightMat = (color, state) => (state === 'off' ? M(0xffffff, { tex: lightTex(color, 'off'), kind: 'gloss', reflect: 0.03, rim: 0.1 }) : M(0xffffff, { tex: lightTex(color, state), kind: 'glow' }));

// ------------------------------------------------------------------ shapes
const soup = (p, cos, c, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); uv ? g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)) : metreUV(g); return smooth(g, cos); };
const corner = (w, d) => mix(0.38, 1, clamp((Math.min(w, d) - 1.2) / 1.1)); // sockets and lamps shrink only below 2.3 m
const loop = (w, d, i) => { const X = w / 2 - 0.035, Z = d / 2 - 0.035, a = CUT * corner(w, d) + i * (Math.SQRT2 - 1); return [[X - a, Z - i], [X - i, Z - a], [X - i, -Z + a], [X - a, -Z + i], [-X + a, -Z + i], [-X + i, -Z + a], [-X + i, Z - a], [-X + a, Z - i]]; };
// A profile [[inset, y, brightness = 1], ...] swept round the platform. floor closes its first loop, cells = [v0, v1]: light cells of fixed length.
function sweep(w, d, prof, { floor = false, cells = null } = {}) {
  const R = prof.map(([i, y, k = 1]) => loop(w, d, i).map(([x, z]) => [x, y, z, k])), p = [], c = [], uv = [], n = 8; let u0 = 0;
  const put = (v, u) => { p.push(v[0], v[1], v[2]); c.push(v[3], v[3], v[3]); uv.push(...u); };
  for (let i = 0; i < n; i++) { const k = (i + 1) % n, len = Math.hypot(R[0][i][0] - R[0][k][0], R[0][i][2] - R[0][k][2]), u1 = u0 + Math.max(1, Math.round(len / CELL)) / 3;
    for (let j = 0; j < R.length - 1; j++) { const va = cells ? mix(...cells, j / (R.length - 1)) : 0, vb = cells ? mix(...cells, (j + 1) / (R.length - 1)) : 0; for (const [v, u] of [[R[j][i], [u0, va]], [R[j][k], [u1, va]], [R[j + 1][k], [u1, vb]], [R[j][i], [u0, va]], [R[j + 1][k], [u1, vb]], [R[j + 1][i], [u0, vb]]]) put(v, u); }
    u0 = u1; }
  if (floor) for (let i = 0; i < n; i++) for (const v of [[0, prof[0][1], 0, prof[0][2] ?? 1], R[0][(i + 1) % n], R[0][i]]) put(v, [0, 0]);
  return soup(p, 0.9, c, cells ? uv : null);
}
const inset = (P, r) => P.map((q, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], e = (s, t) => { const l = Math.hypot(t[0] - s[0], t[1] - s[1]); return [-(t[1] - s[1]) / l, (t[0] - s[0]) / l]; }, m = e(a, q), n = e(q, b), k = r / Math.max(0.3, 1 + m[0] * n[0] + m[1] * n[1]); return [q[0] + (m[0] + n[0]) * k, q[1] + (m[1] + n[1]) * k]; });
// A cut plate lying flat: crisp bevel, light edge, a slightly darker field. Outline [x, up] counter-clockwise from above (up = -z).
function plate(P, y0, y1, { bevel = 0.03, band = 0.1, edge = 1.1, field = 0.96, foot = 0.6 } = {}) {
  const R = [[P, y0, foot], [P, y1 - bevel, 0.9], [inset(P, bevel), y1, edge], [inset(P, bevel + band), y1, field]], p = [], c = [], n = P.length, put = (q, y, k) => { p.push(q[0], y, -q[1]); c.push(k, k, k); };
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, [A, ya, ka] = R[j], [B, yb, kb] = R[j + 1]; put(A[i], ya, ka); put(A[k], ya, ka); put(B[k], yb, kb); put(A[i], ya, ka); put(B[k], yb, kb); put(B[i], yb, kb); }
  const T = R[3][0]; for (const f of THREE.ShapeUtils.triangulateShape(T.map((q) => new THREE.Vector2(...q)), [])) for (const i of f) put(T[i], y1, field);
  return soup(p, 0.9, c);
}
const hexPts = (r) => Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * TAU) * r, Math.sin(i / 6 * TAU) * r]);
const hexRay = (a) => { const s = TAU / 6, q = ((a % s) + s) % s - s / 2; return Math.cos(s / 2) / Math.cos(q); }; // distance to a hexagon of radius 1
const clip = (P, nx, ny, o) => { const out = [], f = (q) => q[0] * nx + q[1] * ny - o; P.forEach((a, i) => { const b = P[(i + 1) % P.length], A = f(a), B = f(b); if (A >= 0) out.push(a); if ((A >= 0) !== (B >= 0)) { const t = A / (A - B); out.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]); } }); return out; };
// The deck plate between two seams (directions a0 < a1), cut out round the hexagonal pad of radius r.
function sector(w, d, a0, a1, half, r) {
  let P = loop(w, d, 0.265).map(([x, z]) => [x, -z]).reverse(); if (THREE.ShapeUtils.area(P.map((q) => new THREE.Vector2(...q))) < 0) P.reverse();
  P = clip(P, -Math.sin(a0), Math.cos(a0), half); P = clip(P, Math.sin(a1), -Math.cos(a1), half);
  const apex = P.reduce((b, q, i) => (Math.hypot(...q) < Math.hypot(...P[b]) ? i : b), 0), edge = (a, s) => { let t = r; for (let i = 0; i < 8; i++) { const x = Math.cos(a) * t - Math.sin(a) * half * s, y = Math.sin(a) * t + Math.cos(a) * half * s; t += r * hexRay(Math.atan2(y, x)) - Math.hypot(x, y); } return [Math.cos(a) * t - Math.sin(a) * half * s, Math.sin(a) * t + Math.cos(a) * half * s]; };
  const A = edge(a0, 1), B = edge(a1, -1), mid = []; for (let i = -6; i < 13; i++) { const q = i / 6 * TAU; if (q > a0 + 0.16 && q < a1 - 0.16) mid.push([Math.cos(q) * r, Math.sin(q) * r]); }
  P.splice(apex, 1, B, ...mid.reverse(), A); return P;
}
// A cogwheel facing +z: bevelled teeth, a face cut back between rim and hub, a raised hub. Every band has one flat shade of its own.
function gear(R, depth, teeth = 8) {
  const z = depth / 2, n = teeth * 4, p = [], c = [], put = (k, ...v) => { for (const q of v) { p.push(...q); c.push(k, k * 0.95, k * 1.12); } };
  const cog = (r, y) => Array.from({ length: n }, (_, i) => { const a = (Math.floor(i / 4) + [0, 0.13, 0.43, 0.56][i % 4]) / teeth * TAU, k = i % 4 === 1 || i % 4 === 2 ? r : r - R * 0.23; return [Math.cos(a) * k, Math.sin(a) * k, y]; });
  const round = (r, y, m = n / 2) => Array.from({ length: m }, (_, i) => { const a = (i + 0.14) / m * TAU; return [Math.cos(a) * r, Math.sin(a) * r, y]; });
  const band = (A, B, k) => { for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; put(k, A[i], A[j], B[j], A[i], B[j], B[i]); } };
  const a = cog(R, -z), b = cog(R, z - 0.02), f = cog(R - 0.02, z), h = round(R * 0.6, z), l = round(R * 0.54, z - 0.05), u = round(R * 0.34, z - 0.06, 8), t = round(R * 0.34, z + 0.05, 8), o = round(R * 0.27, z + 0.07, 8);
  band(a, b, 0.8); band(b, f, 1.35);
  for (let i = 0; i < n; i += 2) { const j = (i + 1) % n, k = (i + 2) % n, H = h[i / 2], K = h[(i / 2 + 1) % h.length]; put(1, f[i], f[j], H, f[j], K, H, f[j], f[k], K); }
  band(h, l, 0.5); for (let i = 1; i < l.length - 1; i++) put(0.42, l[0], l[i], l[i + 1]); band(u, t, 1.1); band(t, o, 1.7); for (let i = 1; i < o.length - 1; i++) put(1.45, o[0], o[i], o[i + 1]);
  for (let i = 0; i < n; i++) put(0.55, [0, 0, -z], a[(i + 1) % n], a[i]);
  return soup(p, 0.9, c, Array.from({ length: p.length / 3 }, () => [0.17, 0.5]).flat());
}
const radial = (g, R, v = 0.25) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, clamp(R(p.getX(i), p.getY(i), p.getZ(i)), 0.02, 0.98), v); return g; };

// ------------------------------------------------------------------ state
// k: how far the platform has woken (0 off .. 1 on, may overshoot a little). lit: lights on. frame: which light cell leads (0..2).
export function setSignal(g, on, { k = on ? 1 : 0, lit = on, frame = 0 } = {}) {
  const mat = lightMat(g.userData.channelColor, lit ? ((frame % 3) + 3) % 3 : 'off');
  for (const n of ['lights', 'glow']) for (const m of g.getObjectByName(n).children) if (m.isMesh) m.material = mat;
  g.getObjectByName('lights').position.y = g.userData.rise * k; const s = g.getObjectByName('shutter').children[0]; if (s) s.morphTargetInfluences[0] = clamp(k / 0.7); // the blades are home before the lamps
}
export const turnGears = (g, angle) => { for (let i = 0, n; (n = g.getObjectByName('gears' + i)); i++) n.rotation.z = angle * (i % 2 ? -1 : 1); };

function build(opts = {}) {
  const [w, d] = dims(opts), color = new THREE.Color(opts.color ?? CHANNEL).getHex(), q = Math.min(1, (Math.min(w, d) - 0.5) / 2.1), m = new Model(), cs = corner(w, d), rise = RISE * (0.5 + 0.5 * cs), X = w / 2 - IN * cs, Z = d / 2 - IN * cs;
  const body = M(BODY, { tex: enamel(), kind: 'gloss', reflect: 0.07, glow: 0.1 }), metal = M(0xffffff, { kind: 'metal', tex: turned(), reflect: 0.42, glow: 0.1 }), off = lightMat(color, 'off');
  const glow = m.node('glow'), lights = m.node('lights'), shutter = m.node('shutter'), steel = { tone: STEEL }, dark = { tone: DARK };
  // hull: dark tray, sloping light skirt, purple beam on top
  m.add(sweep(w, d, [[0.075, 0.03, 0.9], [0.06, 0.05, 1.25], [0.08, 0.09, 1]]), metal, { tone: 0x8f82cc });
  m.add(sweep(w, d, [[0.26, -0.03, 0.9], [0.2, 0, 1.2], [0.075, 0.03, 0.85]], { floor: true }), body, { tone: 0x8a78b8, ao: false });
  m.add(sweep(w, d, [[0.082, 0.085], [0.068, 0.105], [0.068, 0.32]], { cells: [0.76, 0.995] }), off, { in: glow, ao: false });
  m.add(sweep(w, d, [[0.11, 0.272, 0.6], [0.055, 0.31, 0.8], [0.055, 0.505, 1], [0.085, 0.54, 1.22], [0.225, 0.54, 1.05], [0.25, 0.515, 0.85], [0.25, 0.42, 0.65]]), body, { tone: BEAM });
  const fl = loop(w, d, 0.2), bed = []; fl.forEach((a, i) => { const b = fl[(i + 1) % 8]; bed.push(0, 0.3, 0, a[0], 0.3, a[1], b[0], 0.3, b[1]); }); m.add(soup(bed, 0.9), metal, { ...dark, shade: 0.6, ao: false }); // the bed under the deck: closes the slots
  // deck: four plates, a light seam between each two, running from the corner sockets to the pad
  const R = PAD * q, th = Math.atan2(Z, X), dirs = [th, Math.PI - th, Math.PI + th, TAU - th], thin = 0.066 * Math.max(0.68, q), half = Math.max(thin, Math.min(thin * (1 + 0.9 * sstep(1.6, 3.2, Math.max(w, d) / Math.min(w, d))), R * 0.74 * Math.min(Math.sin(th), Math.cos(th)))); // wider on long shapes, where they lie at a low angle
  dirs.forEach((a, i) => { m.add(plate(sector(w, d, a, i < 3 ? dirs[i + 1] : dirs[0] + TAU, half, R * 0.93), 0.3, 0.5, { bevel: 0.03 * Math.max(0.5, q), band: 0.1 * q * q }), body);
    const r0 = R * 0.9, r1 = Math.hypot(X, Z) - 0.2 * cs, L = r1 - r0, n = Math.max(1, Math.round(L / CELL)) / 3, c = Math.cos(a), s = Math.sin(a), pt = (r, y, o) => [c * r - s * o, y, -(s * r + c * o)], p = [], uv = [];
    for (const [o0, y0, v0, o1, y1, v1] of [[-half - 0.01, 0.455, 0.51, -half * 0.5, 0.478, 0.58], [-half * 0.5, 0.478, 0.58, half * 0.5, 0.478, 0.67], [half * 0.5, 0.478, 0.67, half + 0.01, 0.455, 0.74]]) { const A = pt(r0, y0, o0), B = pt(r1, y0, o0), E = pt(r1, y1, o1), F = pt(r0, y1, o1); p.push(...A, ...B, ...E, ...A, ...E, ...F); uv.push(0, v0, n, v0, n, v1, 0, v0, n, v1, 0, v1); }
    m.add(soup(p, 0.5, null, uv), off, { in: glow, ao: false }); });
  // the pad: a metal hexagon with six shutter blades in the channel's paint, a lens underneath them
  const ring = [], H = HOLE * q, rows = [[R, 0.44, 0.55], [R, 0.535, 0.95], [R - 0.03, 0.56, 1.25], [H + 0.02, 0.56, 1.1], [H, 0.545, 0.85], [H, 0.36, 0.4]], rc = []; const a6 = (i) => hexPts(1)[i % 6];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const [ra, ya, ka] = rows[j], [rb, yb, kb] = rows[j + 1], f = (r, y, n) => [a6(n)[0] * r, y, -a6(n)[1] * r]; for (const [v, k] of [[f(ra, ya, i), ka], [f(ra, ya, i + 1), ka], [f(rb, yb, i + 1), kb], [f(ra, ya, i), ka], [f(rb, yb, i + 1), kb], [f(rb, yb, i), kb]]) { ring.push(...v); rc.push(k, k, k); } }
  m.add(soup(ring, 0.9, rc), metal, steel);
  m.add(lathe([[H + 0.03, 0.365], [0, 0.365]], { seg: 6, fillet: 0 }), metal, { ...dark, r: [0, Math.PI / 6, 0], shade: 0.5, ao: false });
  const paintMat = M(shutterPaint(color), { kind: 'gloss', reflect: 0.02, rim: 0.1 });
  for (let i = 0; i < 6; i++) { const v = (a, r, o = 0) => [Math.cos(a * TAU / 6) * r, Math.sin(a * TAU / 6) * r + o], b = plate([v(-0.5, H - 0.014, 0.005), v(0.5, H - 0.014, -0.005), v(1.5, 0.07 * q, -0.005), v(0.5, 0.07 * q, 0.005)], 0.47, 0.515, { bevel: 0.012, band: 0.05, edge: 1.12, field: 0.9, foot: 0.45 });
    const p = b.attributes.position; for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + p.getZ(j) / H * 0.035); m.add(b, paintMat, { in: shutter, r: [0, (i + 0.5) / 6 * TAU, 0], ao: false }); }
  m.add(radial(lathe([[H * 0.97, 0.2], [H * 0.97, 0.33], [H * 0.86, 0.36], [0, 0.375]], { seg: 6, fillet: 0, cos: 0.8 }), (x, y, z) => y < 0.3 ? 1 : Math.hypot(x, z) / H * 0.98), off, { in: lights, p: [0, RISE - rise, 0], r: [0, Math.PI / 6, 0], ao: false });
  // corners: a turned metal socket right through the platform, a lamp that rises out of it, a small lens below
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = [x * X, 0, z * Z], foot = 0.59 - rise; // foot: where a raised lamp leaves its socket
    m.add(lathe([[0.2, -0.05], [0.29, 0.02], [0.29, 0.5], [0.25, 0.56], [0.2, 0.56], [0.165, 0.5]], { seg: 12, fillet: 0, cos: 0.75 }), metal, { ...steel, p, s: [cs, 1, cs], shade: (a, y, c, nx, ny) => (y < 0 ? 0.62 : y < 0.1 ? 0.8 : ny > 0.35 ? 1.2 : y > 0.54 ? 1 : 0.98) * (y > 0.49 && Math.hypot(a, c) < 0.19 ? 0.45 : 1) });
    m.add(radial(lathe([[0.18, foot - 0.04], [0.18, foot], [0.18, foot + 0.09], [0.18, 0.55], [0.155, 0.55 + 0.055 * cs], [0.09, 0.55 + 0.09 * cs], [0, 0.55 + 0.1 * cs]], { seg: 10, fillet: 0, cos: 0 }), (a, y, c) => (y < foot + 0.01 ? 1 : y < 0.549 ? 1 - 5.2 * (y - foot) : Math.hypot(a, c) * 2)), off, { in: lights, p, s: [cs, 1, cs], ao: false });
    m.add(radial(lathe([[0, -0.075], [0.2, -0.045]], { seg: 8, fillet: 0, cos: 0 }), (a, y, c) => Math.hypot(a, c) * 4), off, { in: glow, p, s: [cs, 1, cs], ao: false }); }
  // below: a light plate, then gears on axles held by two hangers each
  m.add(radial(lathe([[0, -0.055], [0.45 * q, -0.05], [0.5 * q, -0.015]], { seg: 6, fillet: 0, cos: 0.9 }), (x, y, z) => Math.hypot(x, z) / (0.52 * q)), off, { in: glow, r: [0, Math.PI / 6, 0], ao: false });
  const GR = 0.42 * Math.max(0.75, q), gz = d / 2 - 0.42, Y = -0.16, tooth = gear(GR, 0.18);
  spread(w, 3.2).slice(0, 4).forEach((s, i) => { const g = m.node('gears' + i, [s.x, Y, 0]);
    for (const z of [-1, 1]) { const r = [0, z < 0 ? Math.PI : 0, 0.1]; m.add(tooth, metal, { in: g, p: [0, 0, z * gz], r, tone: GEAR, ao: false });
      m.add(new THREE.BoxGeometry(0.2, 0.3, 0.1), metal, { ...dark, p: [s.x, -0.13, z * (gz - 0.22)] }); }
    m.add(lathe([[0.06, -gz], [0.06, gz]], { seg: 6, fillet: 0, cos: 0 }), metal, { ...steel, in: g, r: [Math.PI / 2, 0, 0], ao: false }); });
  const g = m.done({ ground: false, ao: 0.35 }); g.userData.channelColor = color; g.userData.rise = rise;
  // opening the shutter: every blade draws back under its own side of the metal hexagon and widens to that side's full length, so no tips are left standing (one morph target: all six are one draw call)
  const mesh = shutter.children[0], P = mesh.geometry.attributes.position, N = P.count / 6, o = new Float32Array(P.count * 3), ap = Math.cos(TAU / 12) * H, T = 0.07 * q;
  const away = (x, y, ax, ay, bx, by) => Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay); // distance to a blade's long edge
  for (let i = 0; i < P.count; i++) { const a = -(Math.floor(i / N) + 0.5) / 6 * TAU, c = Math.cos(a), s = Math.sin(a), r = P.getX(i) * c + P.getZ(i) * s, l = P.getZ(i) * c - P.getX(i) * s, r2 = ap + (0.025 + 0.05 * clamp(r / ap)) * q;
    const e0 = away(r, -l, ap, -H / 2, T * Math.cos(TAU / 12), T / 2), e1 = away(r, -l, ap, H / 2, 0, T), l2 = -mix(-1, 1, e0 / (e0 + e1)) * r2 * Math.tan(TAU / 12);
    o[i * 3] = r2 * c - l2 * s; o[i * 3 + 1] = Math.min(P.getY(i), 0.52) - 0.045; o[i * 3 + 2] = r2 * s + l2 * c; }
  mesh.geometry.morphAttributes.position = [new THREE.BufferAttribute(o, 3)]; mesh.updateMorphTargets();
  setSignal(g, !!opts.on); return g;
}
export default {
  id: 'signal_platform', label: 'Signal Platform', family: 'Contraptions', size: [3, 0.5, 3], build,
  animate(g, t, opts = {}) {
    if (!opts.cycle) { setSignal(g, !!opts.on, { frame: Math.floor(t * 5) }); turnGears(g, opts.on ? -t * TAU / 4 : 0); return; }
    // the signal comes at 1 s and goes at 4 s: a flicker, the lamps jump up past their mark and settle; they sink more slowly
    const u = ((t % 5) + 5) % 5, a = u - 1.12, k = u < 1.12 ? -0.12 * sstep(1, 1.1, u) : u < 4 ? 1 - Math.exp(-9 * a) * Math.cos(15 * a) : 1 - sstep(4, 4.45, u);
    setSignal(g, u > 1 && u < 4, { k, frame: Math.floor(t * 5) }); turnGears(g, -TAU / 8 * (u < 1.2 ? 0 : u < 4 ? (u - 1.2) * 2 : 5.6 + 0.4 * sstep(4, 4.6, u)));
  },
  variants: [{ label: 'Signal off', opts: {} }, { label: 'Signal on', opts: { on: true } }, { label: 'The signal comes and goes', opts: { cycle: true } }, { label: 'Blue channel, on', opts: { on: true, color: 0x4d8dff } }, { label: 'Yellow channel, off', opts: { color: 0xffd23f } }, { label: 'Yellow channel, on', opts: { on: true, color: 0xffd23f } }, { label: 'Purple channel, off', opts: { color: 0x9b6bff } }, { label: 'Purple channel, on', opts: { on: true, color: 0x9b6bff } }, { label: 'Small 1.5 x 1.5 m, on', opts: { size: [1.5, 0.5, 1.5], on: true } }, { label: 'Long 7 x 2 m, off', opts: { size: [7, 0.5, 2] } }, { label: 'Big 6 x 4 m, on', opts: { size: [6, 0.5, 4], on: true } }],
  hitbox: (opts = {}) => { const [w, d] = dims(opts); return [{ type: 'box', size: [w, 0.5, d], note: 'solid, stand on it. The lamps and the gears are harmless and walk-through' }]; },
  palette: [{ key: 'body', label: 'Body', design: '#a65ff2', shades: ['#7f45b5', '#56318f'] }, { key: 'metal', label: 'Metal', design: '#d6d2f2', shades: ['#7f7aa6'] }, { key: 'under', label: 'Underside', design: '#4a3a86', shades: [] }],
  paletteKeeps: ['#ff4d4d'], // the channel's colour comes from its channel
  notes: 'A hovering signal box in purple. A shutter covers the hexagonal pad and the corner lamps sit low while it waits. When its signal comes, the shutter opens on a bright light, the lamps jump up, light runs round the skirt and along the deck, and the gears turn. The purple deck, coloured skirt, coloured hexagon, four lamps and gears on an axle are all kept from Build 42.',
};
