import { Model, THREE, M, lathe, extrude, paint, css, rbox, smooth, metreUV, clamp, mix, sstep, spread, TAU } from '../worldkit.js';
// Third round: a signal box that hovers. A purple beam frame holds four deck plates between metal corner sockets; light seams join the
// sockets to a hexagonal shutter. OFF: shutter shut, lamps sunk, every light dull. ON: shutter open, lamps up, lights running.
const CHANNEL = 0xff4d4d, BODY = 0xa65ff2, BEAM = 0xc2a4e4, STEEL = 0xd6d2f2, DARK = 0x4a3a86;
const RISE = 0.17, CUT = 0.28, IN = 0.3, PAD = 0.8, HOLE = 0.665, CELL = 0.4;
const dims = (o = {}) => { const s = o.size || [3, 0.5, 3]; return [Math.max(1.2, s[0]), Math.max(1.2, s[2])]; };

// ------------------------------------------------------------------ painted surfaces
// purple enamel: broad diagonal sheen, a little unevenness. 2 m
const bands = (g, w, h, list, slant) => { for (const [x, k, c, a] of list) for (const o of [-w, 0, w, w * 2]) { const q = g.createLinearGradient(x + o, 0, x + o + k, 0); q.addColorStop(0, css(c, 0)); q.addColorStop(0.35, css(c, a)); q.addColorStop(0.65, css(c, a)); q.addColorStop(1, css(c, 0)); g.save(); g.transform(1, 0, slant ? -w / h : 0, 1, 0, 0); g.fillStyle = q; g.fillRect(x + o, 0, k, h); g.restore(); } };
const enamel = () => paint('sigEnamel', 128, 128, 2, (g, w, h) => { g.fillStyle = '#e4def2'; g.fillRect(0, 0, w, h); bands(g, w, h, [[4, 44, '#ffffff', 0.95], [52, 14, '#ffffff', 0.8], [78, 40, '#b9a6e0', 0.7]], true); });
// turned metal: upright light and dark bands, like a polished cylinder. 1 m
const turned = () => paint('sigTurned', 128, 64, 1, (g, w, h) => { g.fillStyle = '#dcdcee'; g.fillRect(0, 0, w, h); bands(g, w, h, [[2, 30, '#ffffff', 1], [30, 26, '#8f86bd', 0.75], [62, 16, '#ffffff', 0.9], [84, 38, '#a49cc9', 0.65]], false); });
// A channel whose colour is close to the purple body is painted paler while it is off, so the pad and the skirt never vanish into it.
function unlit(color) { const c = new THREE.Color(color), a = c.getHSL({}), b = new THREE.Color(BODY).getHSL({}), near = 1 - sstep(0.03, 0.09, Math.abs(a.h - b.h)); return c.lerp(new THREE.Color(0xf6d2ff), 0.42 * near); }
// The lights are one small picture per channel colour and state: [skirt cells | seam cells | round lenses (u = from the centre out)].
function lightTex(color, state) { // state: 'off' or the lit cell 0..2
  return paint(`sigLight${color}:${state}`, 128, 128, 1, (g, w) => {
    const on = state !== 'off', c = on ? new THREE.Color(color) : unlit(color), to = (h, k) => css(c.clone().lerp(new THREE.Color(h), k).getHex());
    // off: the same colour as dark glass, shifted towards violet. on: full colour with a white-hot middle
    const deep = to(0x2a0f4a, on ? 0.2 : 0.78), mid = on ? to(0xffffff, 0) : to(0x3a0f55, 0.26), lite = on ? to(0xffffff, 0.4) : to(0x5a3a80, 0.22), hot = on ? to(0xffffff, 0.94) : to(0xf0d8f0, 0.3);
    // two glass strips. Off: a glint along the top. On: full colour with a bright core, and one soft white light travelling along it
    const cells = (y, h) => { const q = g.createLinearGradient(0, y, 0, y + h), seam = y > 0;
      for (const [t, k] of on ? [[0, mid], [seam ? 0.3 : 0.2, mid], [0.42, lite], [0.58, lite], [seam ? 0.7 : 0.8, mid], [1, mid]] : [[0, mid], [0.16, mid], [0.2, hot], [0.3, hot], [0.34, mid], [0.62, mid], [1, deep]]) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, y, w, h);
      if (on) for (const o of [-w, 0, w]) { const x = (state + 0.5) * w / 3 + o, r = w * 0.24, L = g.createLinearGradient(x - r, 0, x + r, 0); for (const [t, a] of [[0, 0], [0.3, 0.85], [0.42, 1], [0.58, 1], [0.7, 0.85], [1, 0]]) L.addColorStop(t, `rgba(255,255,255,${a * 0.94})`); g.fillStyle = L; g.fillRect(x - r, y, r * 2, h); } };
    cells(0, 32); cells(32, 32);
    const q = g.createLinearGradient(0, 0, w, 0); for (const [t, k] of on ? [[0, hot], [0.36, hot], [0.62, lite], [0.8, mid], [1, mid]] : [[0, hot], [0.2, lite], [0.55, mid], [1, deep]]) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, 64, w, 64);
  });
}
const lightMat = (color, state) => (state === 'off' ? M(0xffffff, { tex: lightTex(color, 'off'), kind: 'gloss', reflect: 0.05 }) : M(0xffffff, { tex: lightTex(color, state), kind: 'glow' }));

// ------------------------------------------------------------------ shapes
const soup = (p, cos, c, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); uv ? g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)) : metreUV(g); return smooth(g, cos); };
const corner = (w, d) => clamp(Math.min(w, d) / 2.2, 0.68, 1); // sockets and lamps shrink only below 2.2 m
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
function plate(P, y0, y1, { bevel = 0.03, band = 0.1, edge = 1.16, field = 0.96, foot = 0.6 } = {}) {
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
const radial = (g, R, v = 0.25) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, clamp(R(p.getX(i), p.getY(i), p.getZ(i)), 0.02, 0.98), v); return g; };

// ------------------------------------------------------------------ state
// k: how far the platform has woken (0 off .. 1 on, may overshoot a little). lit: lights on. frame: which light cell leads (0..2).
export function setSignal(g, on, { k = on ? 1 : 0, lit = on, frame = 0 } = {}) {
  const mat = lightMat(g.userData.channelColor, lit ? ((frame % 3) + 3) % 3 : 'off');
  for (const n of ['lights', 'glow']) for (const m of g.getObjectByName(n).children) if (m.isMesh) m.material = mat;
  g.getObjectByName('lights').position.y = RISE * k; const s = g.getObjectByName('shutter').children[0]; if (s) s.morphTargetInfluences[0] = clamp(k);
}
export const turnGears = (g, angle) => { for (let i = 0, n; (n = g.getObjectByName('gears' + i)); i++) n.rotation.z = angle * (i % 2 ? -1 : 1); };

function build(opts = {}) {
  const [w, d] = dims(opts), color = new THREE.Color(opts.color ?? CHANNEL).getHex(), q = Math.min(1, (Math.min(w, d) - 0.5) / 2.1), m = new Model(), cs = corner(w, d), X = w / 2 - IN * cs, Z = d / 2 - IN * cs;
  const body = M(BODY, { tex: enamel(), kind: 'gloss', reflect: 0.07, glow: 0.1 }), metal = M(0xffffff, { kind: 'metal', tex: turned(), reflect: 0.42, glow: 0.1 }), off = lightMat(color, 'off');
  const glow = m.node('glow'), lights = m.node('lights'), shutter = m.node('shutter'), steel = { tone: STEEL }, dark = { tone: DARK };
  // hull: dark tray, sloping light skirt, purple beam on top
  m.add(sweep(w, d, [[0.05, 0.05, 1], [0.02, 0.07, 1.3], [0.05, 0.09, 1]]), metal, { tone: 0x8f82cc });
  m.add(sweep(w, d, [[0.4, 0.01, 0.95], [0.36, -0.03, 0.8], [0.22, -0.03, 1], [0.19, -0.005, 1.25], [0.05, 0.05, 0.85]], { floor: true }), body, { tone: 0x8a78b8, ao: false });
  m.add(sweep(w, d, [[0.035, 0.08], [0.015, 0.125], [0.085, 0.285]], { cells: [0.76, 0.99] }), off, { in: glow, ao: false });
  m.add(sweep(w, d, [[0.12, 0.27, 0.6], [0.055, 0.275, 0.62], [0.055, 0.31, 0.8], [0.055, 0.505, 1], [0.085, 0.54, 1.22], [0.225, 0.54, 1.05], [0.25, 0.515, 0.8], [0.25, 0.4, 0.5]]), body, { tone: BEAM });
  const fl = loop(w, d, 0.2), bed = []; fl.forEach((a, i) => { const b = fl[(i + 1) % 8]; bed.push(0, 0.3, 0, a[0], 0.3, a[1], b[0], 0.3, b[1]); }); m.add(soup(bed, 0.9), metal, { ...dark, shade: 0.6, ao: false }); // the bed under the deck: closes the slots
  // deck: four plates, a light seam between each two, running from the corner sockets to the pad
  const R = PAD * q, th = Math.atan2(Z, X), dirs = [th, Math.PI - th, Math.PI + th, TAU - th], half = 0.075 * Math.max(0.8, q);
  dirs.forEach((a, i) => { m.add(plate(sector(w, d, a, i < 3 ? dirs[i + 1] : dirs[0] + TAU, half, R * 0.93), 0.3, 0.5, { bevel: 0.03 * Math.max(0.5, q), band: 0.1 * q * q }), body);
    const r0 = R * 0.9, r1 = Math.hypot(X, Z) - 0.2 * cs, L = r1 - r0, n = Math.max(1, Math.round(L / CELL)) / 3, c = Math.cos(a), s = Math.sin(a), pt = (r, y, o) => [c * r - s * o, y, -(s * r + c * o)], p = [], uv = [];
    for (const [o0, y0, v0, o1, y1, v1] of [[-half - 0.01, 0.455, 0.51, -half * 0.5, 0.478, 0.58], [-half * 0.5, 0.478, 0.58, half * 0.5, 0.478, 0.67], [half * 0.5, 0.478, 0.67, half + 0.01, 0.455, 0.74]]) { const A = pt(r0, y0, o0), B = pt(r1, y0, o0), E = pt(r1, y1, o1), F = pt(r0, y1, o1); p.push(...A, ...B, ...E, ...A, ...E, ...F); uv.push(0, v0, n, v0, n, v1, 0, v0, n, v1, 0, v1); }
    m.add(soup(p, 0.5, null, uv), off, { in: glow, ao: false }); });
  // the pad: a metal hexagon with six shutter blades in the channel's paint, a lens underneath them
  const ring = [], H = HOLE * q, rows = [[R, 0.44, 0.55], [R, 0.535, 0.95], [R - 0.03, 0.56, 1.25], [H + 0.02, 0.56, 1.1], [H, 0.545, 0.85], [H, 0.36, 0.4]], rc = []; const a6 = (i) => hexPts(1)[i % 6];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const [ra, ya, ka] = rows[j], [rb, yb, kb] = rows[j + 1], f = (r, y, n) => [a6(n)[0] * r, y, -a6(n)[1] * r]; for (const [v, k] of [[f(ra, ya, i), ka], [f(ra, ya, i + 1), ka], [f(rb, yb, i + 1), kb], [f(ra, ya, i), ka], [f(rb, yb, i + 1), kb], [f(rb, yb, i), kb]]) { ring.push(...v); rc.push(k, k, k); } }
  m.add(soup(ring, 0.9, rc), metal, steel);
  m.add(lathe([[H + 0.03, 0.3], [H + 0.03, 0.365], [0, 0.365]], { seg: 6, fillet: 0 }), metal, { ...dark, r: [0, Math.PI / 6, 0], shade: 0.5, ao: false });
  const paintMat = M(unlit(color).getHex(), { kind: 'gloss', reflect: 0.06, glow: 0.06 });
  for (let i = 0; i < 6; i++) { const v = (a, r, o = 0) => [Math.cos(a * TAU / 6) * r, Math.sin(a * TAU / 6) * r + o], b = plate([v(-0.5, H - 0.014, 0.005), v(0.5, H - 0.014, -0.005), v(1.5, 0.12 * q, -0.005), v(0.5, 0.12 * q, 0.005)], 0.47, 0.515, { bevel: 0.012, band: 0.05, edge: 1.12, field: 0.9, foot: 0.45 });
    const p = b.attributes.position; for (let j = 0; j < p.count; j++) p.setY(j, p.getY(j) + p.getZ(j) / H * 0.035); m.add(b, paintMat, { in: shutter, r: [0, (i + 0.5) / 6 * TAU, 0], ao: false }); }
  m.add(radial(lathe([[H * 0.86, 0.28], [H * 0.86, 0.32], [H * 0.72, 0.355], [0, 0.375]], { seg: 6, fillet: 0, cos: 0.8 }), (x, y, z) => Math.hypot(x, z) / H * 0.95), off, { in: lights, r: [0, Math.PI / 6, 0], ao: false });
  // corners: a turned metal socket right through the platform, a lamp that rises out of it, a small lens below
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = [x * X, 0, z * Z];
    m.add(lathe([[0.13, -0.05], [0.22, -0.05], [0.29, 0.02], [0.29, 0.5], [0.255, 0.56], [0.2, 0.56], [0.195, 0.42]], { seg: 12, fillet: 0, cos: 0.75 }), metal, { ...steel, p, s: [cs, 1, cs], shade: (a, y, c, nx, ny) => (y < 0 ? 0.62 : y < 0.1 ? 0.8 : ny > 0.35 ? 1.2 : y > 0.54 ? 1 : 0.98) * (Math.hypot(a, c) < 0.21 && y > 0.1 && ny < 0.5 ? 0.55 : 1) });
    m.add(radial(lathe([[0.18, 0.37], [0.18, 0.55], [0.155, 0.605], [0.09, 0.64], [0, 0.65]], { seg: 10, fillet: 0, cos: 0 }), (a, y, c) => (y < 0.56 ? 0.72 + (0.56 - y) * 1.6 : Math.hypot(a, c) * 3.8)), off, { in: lights, p, s: [cs, 1, cs], ao: false });
    m.add(radial(lathe([[0, -0.075], [0.1, -0.065], [0.14, -0.04]], { seg: 10, fillet: 0, cos: 0 }), (a, y, c) => Math.hypot(a, c) * 6.4), off, { in: glow, p, s: [cs, 1, cs], ao: false }); }
  // below: a light plate, then gears on axles held by two hangers each
  m.add(radial(lathe([[0, -0.05], [0.42 * q, -0.05], [0.5 * q, -0.015]], { seg: 6, fillet: 0, cos: 0.9 }), (x, y, z) => Math.hypot(x, z) / (0.52 * q)), off, { in: glow, r: [0, Math.PI / 6, 0], ao: false });
  const GR = 0.42 * Math.max(0.75, q), gz = d / 2 - 0.42, Y = -0.16, tooth = extrude(Array.from({ length: 32 }, (_, i) => { const a = (Math.floor(i / 4) + [0, 0.13, 0.43, 0.56][i % 4]) / 8 * TAU, r = i % 4 === 1 || i % 4 === 2 ? GR : GR * 0.78; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.18, { bevel: 0.022, round: 0, bseg: 1 });
  spread(w, 3.2).slice(0, 4).forEach((s, i) => { const g = m.node('gears' + i, [s.x, Y, 0]);
    for (const z of [-1, 1]) { m.add(tooth, metal, { in: g, p: [0, 0, z * gz], r: [0, 0, z * 0.1], tone: 0xc4bee8, ao: false, shade: (x, y) => mix(0.6, 1.12, sstep(GR * 0.4, GR, Math.hypot(x, y))) }); 
      m.add(lathe([[0.15, 0], [0.12, 0.05], [0, 0.05]], { seg: 8, fillet: 0, cos: 0.8 }), metal, { ...steel, in: g, p: [0, 0, z * (gz + 0.075)], r: [z * Math.PI / 2, 0, 0], ao: false });
      m.add(rbox(0.2, 0.3, 0.1, 0.025, { seg: 1 }), metal, { ...dark, p: [s.x, -0.28, z * (gz - 0.22)] }); }
    m.add(lathe([[0.06, -gz], [0.06, gz]], { seg: 6, fillet: 0, cos: 0 }), metal, { ...steel, in: g, r: [Math.PI / 2, 0, 0], ao: false }); });
  const g = m.done({ ground: false, ao: 0.35 }); g.userData.channelColor = color;
  // opening the shutter: every blade draws back to its own side of the hexagon (one morph target, so all six are one draw call)
  const mesh = shutter.children[0], P = mesh.geometry.attributes.position, N = P.count / 6, o = new Float32Array(P.count * 3), ap = Math.cos(TAU / 12) * H, stay = 0.86;
  for (let i = 0; i < P.count; i++) { const a = -(Math.floor(i / N) + 0.5) / 6 * TAU, c = Math.cos(a), s = Math.sin(a), r = P.getX(i) * c + P.getZ(i) * s, l = P.getZ(i) * c - P.getX(i) * s, r2 = mix(ap * stay, ap, clamp(r / ap)); o[i * 3] = r2 * c - l * s; o[i * 3 + 1] = P.getY(i); o[i * 3 + 2] = r2 * s + l * c; }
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
  palette: [{ key: 'body', label: 'Body', design: '#a65ff2', shades: ['#7f45b5', '#56318f'] }, { key: 'metal', label: 'Metal', design: '#d6d2f2', shades: ['#c4bee8'] }, { key: 'under', label: 'Underside', design: '#4a3a86', shades: [] }],
  paletteKeeps: ['#ff4d4d'], // the channel's colour comes from its channel
  notes: 'A hovering signal box in purple. A shutter covers the hexagonal pad and the corner lamps sit low while it waits. When its signal comes, the shutter opens on a bright light, the lamps jump up, light runs round the skirt and along the deck, and the gears turn. The purple deck, coloured skirt, coloured hexagon, four lamps and gears on an axle are all kept from Build 42.',
};
