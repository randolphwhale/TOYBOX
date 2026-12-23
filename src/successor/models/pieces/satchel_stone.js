// Satchel material: Stone. This file also holds what every satchel material shares (cloth tie, glint, float, drop); satchel_wood.js imports it.
// Ideas weighed: (a) a boulder-let split along its layers and tied like a parcel (the first pass: it read as wrapped plastic); (b) a tall
// cairn of three flat pebbles; (c) a quarry block with a worn cobble riding on it and a small warm pebble leaning at its foot. (c): the fat
// soft-cornered blocks say stone at any size, and the little ammonite in the big one is the thing you want to keep.
import * as K from '../kit.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;

// ===================================================================  the set
export const SET = { red: '#ee3340', stripe: '#ffd23f', green: '#8fd42f', float: 0.18, bob: 0.08, spin: 2.2 };
// One 128 px picture for all ten materials: plain white and stone speckle (top left), sawn rings (top right), bark (middle), split grain (bottom)
const SPECKS = [[11, 26, 1.5, 0, 0.3], [24, 23, 1, 1, 0], [36, 31, 1.9, 0, 0.8], [53, 25, 1.3, 1, 0], [19, 42, 1.3, 0, 1.2], [47, 43, 1.7, 0, 0.2], [32, 47, 1, 1, 0.5], [9, 54, 1.7, 0, 0.9], [26, 56, 1.1, 0, 0], [54, 55, 1.2, 1, 0]];
let atlas = null, setM = null;
const atlasMap = () => atlas ??= K.paint(128, 128, (g) => {
  const zone = (x, y, w, h, c, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = c; g.fillRect(x, y, w, h); g.lineCap = 'round'; fn?.(); g.restore(); }, stroke = (a, b, y, bend, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a, y); g.quadraticCurveTo((a + b) / 2, y + bend * 2, b, y); g.stroke(); };
  zone(0, 0, 64, 16, '#ffffff');
  zone(0, 16, 64, 48, '#d2d2d2', () => { for (const [x, y, r, k, q] of SPECKS) K.oval(g, x, y, r * 1.25, r, k ? '#f4f1ea' : '#acafb8', q); }); // stone speckle, clear of the borders so faces join unseen
  zone(64, 0, 64, 64, '#f8dca2', () => { for (const [r, c] of [[23, '#cf8a43'], [18.5, '#f8dca2'], [10.5, '#cf8a43'], [6.2, '#f8dca2']]) K.oval(g, 97, 32.5, r, r * 0.96, c); });
  zone(0, 64, 128, 40, '#ffffff', () => { for (const [y, a, b, k] of [[71, 5, 122, -1.4], [83, 3, 50, 1.2], [83, 66, 125, 1.2], [95, 8, 120, 1.6]]) { const e = [[], []]; for (let i = 0; i <= 16; i++) { const t = i / 16, h = 2.1 * Math.pow(Math.sin(Math.PI * clamp(t, 0.001, 0.999)), 0.3), x = mix(a, b, t), c = y + k * Math.sin(t * Math.PI * 1.5); e[0].push([x, c - h]); e[1].unshift([x, c + h]); } K.poly(g, [...e[0], ...e[1]], '#8a6350'); } });
  zone(0, 104, 128, 24, '#f3cd8c', () => { for (const [y, a, b] of [[110, 14, 76], [116.5, 52, 120], [122.5, 8, 60]]) stroke(a, b, y, -0.8, 2, '#dca25c'); });
});
export const setMat = () => setM ??= K.mat('#ffffff', { finish: 'matte', map: atlasMap(), vertexColors: true });
// uv helpers, 0..1 inside a zone of the picture
const zoneUV = (x0, x1, y0, y1) => (u, v) => [mix(x0, x1, clamp(u, 0, 1)) / 128, 1 - mix(y1, y0, clamp(v, 0, 1)) / 128];
export const UV = { plain: () => [0.2, 0.95], speck: zoneUV(1, 63, 17, 63), bark: zoneUV(1, 127, 66, 102), grain: zoneUV(2, 126, 106, 126), ring: (u, v) => [0.75 + clamp(u, -1, 1) * 0.235, 0.75 + clamp(v, -1, 1) * 0.235] };
export const uvAll = (g, fn) => { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const q = fn(p.getX(i), p.getY(i), p.getZ(i), i); a[i * 2] = q[0]; a[i * 2 + 1] = q[1]; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };
export const lin = (c, k = 1) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
export const dye = (g, c, fn = () => 1) => { const q = lin(c); return K.tint(uvAll(g, UV.plain), (...a) => { const k = fn(...a); return [q[0] * k, q[1] * k, q[2] * k]; }); };

// The tie: a strip of the red cloth of Pip's scarf, pulled round whatever is there (the outline of `geo` cut at x), knotted at angle
// `at` (0 = top, + = toward the front) with two short ends that carry the yellow scarf stripe.
export function tie(geo, { x = 0, w = 0.05, at = 0.6, th = 0.017, sides = 14, tails = [[-1, 0.15, 0.1], [1, 0.13, -0.25]] } = {}) {
  const pts = [], p = geo.attributes.position, ix = geo.index, v = [V3(), V3(), V3()];
  for (const cut of [x - w * 0.9, x, x + w * 0.9]) for (let i = 0; i < ix.count; i += 3) { for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(p, ix.getX(i + c)); for (let c = 0; c < 3; c++) { const a = v[c], b = v[(c + 1) % 3]; if ((a.x < cut) !== (b.x < cut)) { const t = (cut - a.x) / (b.x - a.x); pts.push([mix(a.z, b.z, t), mix(a.y, b.y, t)]); } } }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && X(h.at(-2), h.at(-1), q) <= 1e-7) h.pop(); h.push(q); } h.pop(); return h; };
  let H = [...half(pts), ...half([...pts].reverse())]; // anticlockwise in (z, y)
  // fewer sides, always outside: drop the shortest edge and run its neighbours on until they meet
  while (H.length > sides) { let best = null; for (let i = 0; i < H.length; i++) { const n = H.length, a = H[(i + n - 1) % n], b = H[i], c = H[(i + 1) % n], d = H[(i + 2) % n], r = [b[0] - a[0], b[1] - a[1]], s = [c[0] - d[0], c[1] - d[1]], den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-9) continue; const t = ((d[0] - a[0]) * s[1] - (d[1] - a[1]) * s[0]) / den; if (t < 1) continue; const m = [a[0] + r[0] * t, a[1] + r[1] * t], area = Math.abs(X(b, c, m)); if (!best || area < best.area) best = { i, m, area }; } if (!best) break; H[best.i] = best.m; H.splice((best.i + 1) % H.length, 1); }
  const n = H.length, N = H.map((q, i) => { const a = H[(i + n - 1) % n], c = H[(i + 1) % n], e = (s, t) => { const dx = t[0] - s[0], dy = t[1] - s[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; }, A = e(a, q), B = e(q, c), k = 1 + A[0] * B[0] + A[1] * B[1]; return [(A[0] + B[0]) / k, (A[1] + B[1]) / k]; });
  const prof = [[-w, -0.016], [-w * 0.84, th], [w * 0.84, th], [w, -0.016], [0, -0.024]], wob = (i) => 0.006 * Math.sin(i * 2.1);
  const band = K.skinGrid(5, n, (u, t) => { const i = Math.round(t * n) % n, q = prof[Math.round(u * 5) % 5]; return V3(x + q[0] + wob(i), H[i][1] + N[i][1] * q[1], H[i][0] + N[i][0] * q[1]); });
  // where the knot sits
  const cz = H.reduce((a, q) => a + q[0], 0) / n, cy = H.reduce((a, q) => a + q[1], 0) / n, dz = Math.sin(at), dy = Math.cos(at); let R = 9; for (let i = 0; i < n; i++) { const a = H[i], m = N[i], b = H[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey), nz = ey / l, ny = -ex / l, d = nz * dz + ny * dy; if (d > 1e-6) R = Math.min(R, ((a[0] - cz) * nz + (a[1] - cy) * ny) / d); }
  const O = V3(x, cy + dy * R, cz + dz * R), out = V3(0, dy, dz), down = V3(0, -dz, dy).multiplyScalar(dz >= 0 ? 1 : -1), P = (sx, o, d) => O.clone().add(V3(sx, 0, 0)).addScaledVector(out, o).addScaledVector(down, d);
  const knot = new THREE.SphereGeometry(1, 7, 5); knot.scale(0.046, 0.034, 0.042); K.smooth(knot); knot.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(K.Y, out)); const kp = P(0, th + 0.012, 0); knot.translate(kp.x, kp.y, kp.z);
  const ends = tails.map(([s, len, drop]) => { // ends stand off the knot like short ears, wide and flat
    const t = K.tube([P(s * 0.015, th + 0.012, 0), P(s * (0.03 + len * 0.42), th + 0.045, len * drop * 0.5), P(s * (0.03 + len), th + 0.03, len * drop * 1.4)], (q) => 0.016 + 0.024 * sstep(0, 0.6, q), () => 0.0085, { seg: 4, rings: 5, up: out }).toNonIndexed(), a = t.attributes.position; dye(t, SET.red);
    const S = lin(SET.stripe), C = t.attributes.color, base = 5 * 8; for (let i = 0; i < base * 3; i++) if (((i / 24) | 0) === 3) C.setXYZ(i, ...S); return K.weld(t);
  });
  return K.merge([dye(band, SET.red, (px, y, z) => (Math.abs(px - x) > w * 0.9 ? 0.86 : 1)), dye(knot, SET.red, () => 1.06), ...ends]);
}

// The glint: a soft six-pointed twinkle that opens and shuts near the top of every material
let glG = null;
const glintGeo = () => { if (glG) return glG; const c = 0.0105, L = 0.085, pos = [], idx = []; for (let i = 0; i < 8; i++) pos.push(i & 1 ? c : -c, i & 2 ? c : -c, i & 4 ? c : -c); for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const t = [0, 0, 0]; t[a] = s * L * (a === 1 ? 1.25 : 1); const k = pos.length / 3; pos.push(...t); const b = (a + 1) % 3, d = (a + 2) % 3, q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([m, n]) => (s > 0 ? 1 << a : 0) | (m << b) | (n << d)); for (let i = 0; i < 4; i++) { const e = [k, q[i], q[(i + 1) % 4]]; if (s < 0) e.reverse(); idx.push(...e); } } glG = new THREE.BufferGeometry(); glG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); glG.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); glG.setIndex(idx); glG.computeVertexNormals(); return glG; };

// A finished pickup: joint `spin` floats and turns, `glint` twinkles at `spark`. geo is one merged, vertex-painted mesh, bottom at 0
export function pickup(name, geo, spark) {
  geo.computeBoundingBox(); if (Math.abs(geo.boundingBox.min.y) > 1e-5) { spark = [spark[0], spark[1] - geo.boundingBox.min.y, spark[2]]; geo.translate(0, -geo.boundingBox.min.y, 0); }
  const M = new K.Model(name); M.joint('spin', null, [0, SET.float, 0]); M.add(geo, setMat(), 'spin', { name: name + '_body' });
  M.joint('glint', 'spin', spark); M.add(glintGeo(), K.glow('#fffbe6'), 'glint', { name: 'glintMesh', shadow: false }); return M.root;
}
export function twinkle(g, t) { const u = ((t + 0.1) % 1.9) / 0.6, k = u < 1 ? Math.sin(u * Math.PI) : 0, G = g.userData.J.glint; G.scale.setScalar(Math.max(0.001, k)); G.visible = k > 0.02; G.rotation.y = u * 1.2; }
export function floatIdle(g, t) { const J = g.userData.model.rest(); J.spin.position.y = SET.float + Math.sin(t * 2.6) * SET.bob; J.spin.rotation.y = t * SET.spin; twinkle(g, t); }

// Drop: three pop out of one place, bounce twice, sit, then fly together into a collecting point
const LOOP = 3.6, GO = 2.15, AIM = V3(0, 1.0, 0), SEATS = [[-0.54, 0.62, 0.35], [0.72, -0.36, 0.95], [-0.42, -0.5, 1.3]];
export function buildDrop(make) { const g = new THREE.Group(), it = SEATS.map(() => { const m = make(); g.add(m); return m; }), pop = new THREE.Mesh(glintGeo(), K.glow('#ffe88a')); pop.position.copy(AIM); pop.name = 'collectPop'; g.add(pop); Object.assign(g.userData, { it, pop }); return g; }
const arc = (s, T, h) => 4 * h * (s / T) * (1 - s / T);
export function animDrop(g, t) {
  const u = (t + 1.35) % LOOP; let pop = 0;
  g.userData.it.forEach((m, i) => {
    const [x, z, yaw] = SEATS[i], J = m.userData.model.rest(), s = u - 0.05 - i * 0.07, A = 0.62, B = 0.3, C = 0.16, go = u - GO - i * 0.14; m.visible = s > 0; if (!m.visible) return;
    const d = s < A ? 0.8 * s / A : s < A + B ? 0.8 + 0.15 * (s - A) / B : 0.95 + 0.05 * clamp((s - A - B) / C, 0, 1);
    const y0 = 0.35 * Math.max(0, 1 - s / A), y = s < A ? y0 + arc(s, A, 0.95) : s < A + B ? arc(s - A, B, 0.24) : s < A + B + C ? arc(s - A - B, C, 0.06) : 0;
    let sq = 0; for (const [q, a] of [[A, 0.26], [A + B, 0.14], [A + B + C, 0.07]]) sq += a * Math.max(0, 1 - Math.abs(s - q) / 0.075); // squash on each landing
    if (s < A) sq -= 0.13 * Math.abs(1 - 2 * s / A);
    if (s > 1.05) sq += 0.03 * K.jelly(s - 1.05, 3, 5);
    let k = K.ease(clamp(s / 0.16, 0.15, 1)); m.position.set(x * d, 0, z * d); J.spin.position.y = y; J.spin.rotation.y = yaw + (s < A ? (s / A - 1) * 7 : 0); J.spin.rotation.z = s < A ? Math.sin(s / A * Math.PI) * 0.35 * (i % 2 ? -1 : 1) : 0;
    if (go > -0.16) { sq += 0.16 * Math.max(0, 1 - Math.abs(go + 0.05) / 0.1); }
    if (go > 0) { const f = clamp(go / 0.46, 0, 1), e = f * f; m.position.set(mix(x, AIM.x, e), 0, mix(z, AIM.z, e)); J.spin.position.y = mix(0, AIM.y - 0.12, K.ease(f)) + 0.28 * Math.sin(f * Math.PI); J.spin.rotation.y = yaw + e * 7; k = mix(1, 0.22, sstep(0.45, 1, f)); if (f >= 1) m.visible = false; const b = (go - 0.42) / 0.2; if (b > 0 && b < 1) pop = Math.max(pop, Math.sin(b * Math.PI) * (1.5 + i * 0.5)); }
    J.spin.scale.set(k * (1 + sq * 0.6), k * (1 - sq), k * (1 + sq * 0.6)); twinkle(m, s > 1.1 && go < 0 ? s - 1.2 + i * 0.12 + 1.9 : 0.8);
  });
  const P = g.userData.pop; P.scale.setScalar(Math.max(0.004, pop)); P.rotation.y = u * 3;
}
export const SENSOR = [{ type: 'cylinder', size: [0.55, 0.9], sensor: true, note: 'collect sensor, same as the game uses now' }];

// ===================================================================  the stone
// A worn block: designed planes [nx, ny, nz, distance], melted into each other. The higher `soft`, the crisper the corners. The grid is a
// box fitted to `half`, with lines beside its corners, so the bevels get the triangles; normals come from the formula, not the mesh.
const SPECK = 1 / lin('#d2d2d2')[0]; // the speckle picture is light grey, so that some specks can be lighter than the stone
function cobble({ half, planes, soft = 9, grid, col, top, dark, chips = [] }) {
  const F = planes.map(([x, y, z, d]) => { const n = V3(x, y, z).normalize(); return [n.x / d, n.y / d, n.z / d]; });
  const sum = (q) => F.reduce((a, f) => a + Math.pow(Math.max(0, f[0] * q.x + f[1] * q.y + f[2] * q.z), soft), 0);
  const on = (q) => q.clone().multiplyScalar(Math.pow(sum(q), -1 / soft)); // where the ray through q leaves the stone
  const nrm = (q) => { const n = V3(); for (const f of F) { const k = Math.pow(Math.max(0, f[0] * q.x + f[1] * q.y + f[2] * q.z), soft - 1); n.x += f[0] * k; n.y += f[1] * k; n.z += f[2] * k; } return n.normalize(); };
  const C = lin(col), T = lin(top), D = lin(dark), H = half[1];
  const paintAt = (p, n) => { // sunlit warm top, cool deep foot, corners rubbed a little paler
    const up = sstep(0.35, 0.95, n.y), low = 1 - sstep(-0.9, 0.35, p.y / H + n.y * 0.4), w = F.reduce((a, f) => Math.max(a, (f[0] * p.x + f[1] * p.y + f[2] * p.z)), 0), worn = 1 + 0.7 * sstep(0.99, 0.9, w) * (n.y > -0.2 ? 1 : 0.2);
    return C.map((c, i) => mix(mix(c, T[i], up), D[i], low) * worn * SPECK);
  };
  let tris = []; // each corner: { p, n, c, t }
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const b = (ax + 1) % 3, d = (ax + 2) % 3, A = grid[b], B = grid[d], at = (i, j) => { const q = [0, 0, 0]; q[ax] = s * half[ax]; q[b] = A[i] * half[b]; q[d] = B[j] * half[d]; const p = on(V3(...q)), n = nrm(p); let u = (A[i] + 1) / 2, v = (B[j] + 1) / 2; if (ax === 1) [u, v] = [1 - v, u]; if (s < 0) u = 1 - u; return { p, n, c: paintAt(p, n), t: UV.speck(u, v) }; };
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; if (s < 0) q.reverse();
      if (q[0].p.distanceTo(q[2].p) < q[1].p.distanceTo(q[3].p)) tris.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]); else tris.push([q[1], q[2], q[3]], [q[1], q[3], q[0]]);
    }
  }
  const lerpV = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), c: a.c.map((x, i) => mix(x, b.c[i], t)), t: a.t.map((x, i) => mix(x, b.t[i], t)) });
  for (const [x, y, z, d, tone, scoop = 0.012] of chips) { // a knocked-off corner: cut flat, a pale rubbed rim, then a shallow scoop
    const N = V3(x, y, z).normalize(), out = [], rim = [], h = (v) => v.p.dot(N) - d;
    for (const t of tris) { const poly = []; for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], ha = h(a), hb = h(b); if (ha <= 0) poly.push(a); if ((ha <= 0) !== (hb <= 0)) { const m = ha < hb ? lerpV(a, b, ha / (ha - hb)) : lerpV(b, a, hb / (hb - ha)); poly.push(m); if (!rim.some((r) => r.distanceTo(m.p) < 0.004)) rim.push(m.p); } } for (let i = 1; i < poly.length - 1; i++) out.push([poly[0], poly[i], poly[i + 1]]); }
    const mid = rim.reduce((a, p) => a.add(p), V3()).divideScalar(rim.length), U = Math.abs(N.y) > 0.9 ? V3(1, 0, 0) : K.Y.clone().cross(N).normalize(), W = N.clone().cross(U), ang = (p) => Math.atan2(p.clone().sub(mid).dot(W), p.clone().sub(mid).dot(U)); rim.sort((a, b) => ang(a) - ang(b));
    const E = lin(tone, 1.45), I = lin(tone), put = (p, n, c) => ({ p, n, c, t: UV.plain() }), R = rim.map((p) => { const o = p.clone().sub(mid), r = o.length(); o.normalize(); return [put(p, N.clone().addScaledVector(o, 0.5).normalize(), E), put(p.clone().addScaledVector(o, -Math.min(0.014, r * 0.3)).addScaledVector(N, -scoop * 0.35), N.clone().addScaledVector(o, -0.3).normalize(), I)]; }), M = put(mid.clone().addScaledVector(N, -scoop), N, I.map((q) => q * 0.7));
    R.forEach((a, i) => { const b = R[(i + 1) % R.length]; out.push([a[0], b[0], b[1]], [a[0], b[1], a[1]], [a[1], b[1], M]); }); tris = out;
  }
  tris = tris.filter(([a, b, c]) => b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).length() > 2e-6);
  const g = new THREE.BufferGeometry(), v = tris.flat(); for (const [k, n, f] of [['position', 3, (q) => q.p.toArray()], ['normal', 3, (q) => q.n.toArray()], ['color', 3, (q) => q.c], ['uv', 2, (q) => q.t]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v.flatMap(f), n));
  return { geo: K.weld(g), on, nrm };
}
// A little ammonite standing out of the face it is seen on: a ribbed coil that winds in and gets thinner
function ammonite({ on, nrm }, dir, size, turns = 2.15, steps = 30) {
  const D = V3(...dir), n0 = nrm(on(D)), c = on(D), A = K.Y.clone().cross(n0).normalize(), B = n0.clone().cross(A), pos = [], col = [], idx = [], hi = lin('#e6dcc4'), lo = lin('#6f7686');
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = 0.5 - t * turns * TAU, w = size * mix(0.215, 0.07, Math.pow(t, 0.8)) * (i ? 1 : 0.8), r = size * mix(0.8, 0.02, Math.pow(t, 0.82)), rib = i % 2;
    for (const [o, h] of [[w, -0.006], [w * 0.5, 0.0095], [-w * 0.4, 0.0095], [-w, -0.006]]) { const q = c.clone().addScaledVector(A, Math.cos(a) * (r + o)).addScaledVector(B, Math.sin(a) * (r + o)), s = on(q), k = h > 0 ? h + (rib ? 0 : 0.004) : h; pos.push(...s.addScaledVector(n0, k * (h > 0 ? mix(1.1, 0.9, t) : 1)).toArray()); col.push(...(h > 0 ? (rib ? hi : hi.map((x) => x * 1.05)) : lo)); }
    if (i < steps) for (let k = 0; k < 3; k++) { const p = i * 4 + k; idx.push(p, p + 1, p + 5, p, p + 5, p + 4); }
  }
  idx.push(0, 2, 1, 0, 3, 2); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (V3().fromBufferAttribute(g.attributes.normal, 5).dot(n0) < 0) K.flip(g); K.smooth(g); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return uvAll(g, UV.plain);
}
// The family tie as a short cord round one cobble, across X at x: thin, small knot, two stubby ends dipped in yellow
function cord({ on }, x, at, r = 0.016) {
  const hit = (a) => { let lo = 0, hi = 1; const q = V3(); for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; q.set(x, Math.cos(a) * m, Math.sin(a) * m); q.lengthSq() < on(q).lengthSq() ? (lo = m) : (hi = m); } return V3(x, Math.cos(a) * lo, Math.sin(a) * lo); };
  const n = 16, loop = K.skinGrid(5, n, (u, v) => { const a = v * TAU, p = hit(a), t = hit(a + 0.12).sub(hit(a - 0.12)).normalize(), o = V3(1, 0, 0).cross(t).normalize(); if (o.dot(p) < 0) o.negate(); const b = u * TAU + 0.3; return p.addScaledVector(o, r * 0.45 + Math.sin(b) * r).add(V3(Math.cos(b) * r * 1.35, 0, 0)); });
  const P = hit(at), out = V3(0, Math.cos(at), Math.sin(at)), down = V3(0, -Math.sin(at), Math.cos(at)), O = P.clone().addScaledVector(out, r * 1.1), knot = new THREE.SphereGeometry(1, 7, 5); knot.scale(0.034, 0.026, 0.03); K.smooth(knot); knot.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(K.Y, out)); knot.translate(O.x, O.y, O.z);
  const ends = [[-1, 0.04, 0.075], [1, 0.05, 0.06]].map(([s, dx, dy]) => { const e = K.tube([O.clone(), O.clone().add(V3(s * dx * 0.6, 0, 0)).addScaledVector(out, 0.012).addScaledVector(down, dy * 0.3), O.clone().add(V3(s * dx, 0, 0)).addScaledVector(out, 0.004).addScaledVector(down, dy)], (q) => 0.013 + 0.007 * q, () => 0.009, { seg: 4, rings: 3, up: out }); dye(e, SET.red); const c = e.attributes.color, Yc = lin(SET.stripe); for (let i = 15; i < c.count; i++) if (i < 20 || i >= c.count - 5) c.setXYZ(i, ...Yc); return e; });
  return K.merge([dye(loop, SET.red), dye(knot, SET.red, () => 1.06), ...ends]);
}
function mossGeo({ on, nrm }, dir, size) { // a thick soft dab lying over the edge it grows on
  const c = on(V3(...dir)), D = nrm(c), A = K.Y.clone().cross(D).normalize(), B = D.clone().cross(A);
  const g = K.skinGrid(11, 3, (u, v) => { const a = u * TAU, j = Math.round(v * 3), r = size * (1 + 0.17 * Math.sin(a * 3 + 0.4)) * [1, 0.97, 0.62, 0.01][j], q = on(c.clone().addScaledVector(A, Math.cos(a) * r * 1.3).addScaledVector(B, Math.sin(a) * r)); return q.addScaledVector(nrm(q), [-0.012, 0.01, 0.021, 0.023][j]); });
  return dye(g, SET.green, (x, y, z, nx, ny, nz) => mix(0.66, 1, sstep(0.35, 0.95, nx * D.x + ny * D.y + nz * D.z)));
}
const G5 = [-1, -0.76, -0.27, 0.27, 0.76, 1], G4 = [-1, -0.68, 0, 0.68, 1];
let geo = null;
export function stoneGeo() {
  if (geo) return geo;
  const block = cobble({ half: [0.3, 0.145, 0.205], grid: [G5, G4, G5], soft: 7.5, col: '#586c90', top: '#96968e', dark: '#3f4f74',
    planes: [[-0.05, 1, 0.07, 0.15], [0, -1, 0, 0.15], [-0.06, 0.16, 1, 0.215], [0.08, 0.14, -1, 0.21], [1, 0.2, 0.1, 0.315], [-1, 0.22, 0.12, 0.305], [-0.75, 0.1, -0.8, 0.32], [0.8, 0.05, 0.75, 0.33]], chips: [[0.8, 0.62, 0.42, 0.262, '#8d9db6', 0.02], [-0.7, 0.5, -0.75, 0.268, '#8799b2', 0.018]] });
  const rider = cobble({ half: [0.19, 0.11, 0.155], grid: [G5, G4, G4], soft: 3, col: '#6b7a93', top: '#aca592', dark: '#4c5a78',
    planes: [[0.12, 1, 0.06, 0.12], [0, -1, 0, 0.118], [0.05, 0.2, 1, 0.18], [0, 0.15, -1, 0.18], [1, 0.25, -0.1, 0.215], [-1, 0.1, 0.1, 0.22]] });
  const pebble = cobble({ half: [0.115, 0.08, 0.09], grid: [G4, G4, G4], soft: 2.8, col: '#918c88', top: '#bfae8e', dark: '#5f5d6c',
    planes: [[0.1, 1, 0, 0.092], [0, -1, 0, 0.088], [0, 0.1, 1, 0.112], [0, 0, -1, 0.11], [1, 0.2, 0.1, 0.138], [-1, 0, 0.1, 0.14]] });
  const at = (list, o) => K.place(K.merge(list), o);
  return (geo = K.merge([
    at([block.geo, ammonite(block, [-0.52, 0.02, 1], 0.1)], { p: [0, 0.145, -0.03] }),
    at([rider.geo, cord(rider, -0.05, 0.95), mossGeo(rider, [0.95, 1, 0.12], 0.07)], { p: [-0.075, 0.374, -0.03], r: [0.04, 0.3, 0.09] }),
    at([pebble.geo], { p: [0.15, 0.08, 0.255], r: [0, 0.35, 0.05] }),
  ]));
}
export const makeStone = () => pickup('satchel_stone', stoneGeo(), [0.2, 0.43, 0.06]);

export default {
  id: 'satchel_stone', label: 'Stone', family: 'Items', old: 'satchel_stone',
  blurb: 'A worn blue-grey quarry block with a cobble resting on it and a small warm pebble at its foot. The block has a little fossil spiral on the front and two chipped corners. The cobble has a dab of moss and a short red cord tied round it.',
  build: makeStone, anims: ['idle'], animate: floatIdle, hitbox: SENSOR,
  views: [
    { label: 'In the field', build: makeStone, animate: floatIdle, anims: ['idle'], ground: 'grass' },
    { label: 'Dropped', build: () => buildDrop(makeStone), animate: animDrop, anims: ['drop'], ground: 'grass' },
  ],
  notes: 'THE SET. What makes a satchel material a satchel material, for the other eight too (code: the first half of satchel_stone.js): '
    + '(1) one red scarf-cloth tie with yellow near each end, knotted once. tie(geo, { x, w, at }) fits itself round any shape; Stone wears a thinner cord of its own round one cobble, because a wide strip made it look like a present. Feather, bone, shell and scrap metal are tied like Wood; cloth is a folded bolt with it; goo and spark dust go in a small jar with it over the lid; the gem wears it round the waist. '
    + '(2) Size: about 0.65 m wide and 0.45 m tall, bottom at 0, long side along X. (3) Two main colours of its own, light against dark, and at most one leaf or moss green accent. '
    + '(4) Float 0.18 m, bob 0.08 m, spin 2.2 rad/s, as in the game now, over a plain soft shadow. (5) One cream glint for 0.6 s every 1.9 s near the top (joint "glint"); it replaces the flat coloured sparkle ring. (6) One shared 128 px picture (the stone speckle is in its top left) and one material for all, so the bodies can be batched; the glint is the second draw call. '
    + 'IN THE GAME. The joint "spin" (rest y 0.18) is the node Collectible looks up. No other node is looked up by name. The mesh is satchel_stone_body. '
    + 'matMesh() is also used small on the Satchel Bench: use the exported geometry there, without the glint. The count prop changes only the number collected, not the look, as before. The sensor is unchanged: radius 0.55, height 0.9. The drop animation is a preview: the game moves drops itself; the squash on landing and the shrink into the satchel would need adding there.',
};
