// Satchel material: Stone. This file also holds what every satchel material shares (cloth tie, glint, float, drop); satchel_wood.js imports it.
// Ideas weighed: (a) a boulder-let that split along its layers, the chip kept beside it, tied with a strip of Pip's scarf cloth; (b) three
// river pebbles stacked in a net; (c) a geode cracked open. (b) is the slingshot's pebble again and (c) is the Gem's node, so (a):
// one big pale split face makes it a find rather than scenery, and the tie says somebody wants to keep it.
import * as K from '../kit.js';
const { V3, THREE, sstep, mix, clamp, TAU } = K;

// ===================================================================  the set
export const SET = { red: '#ee3340', stripe: '#ffd23f', green: '#8fd42f', float: 0.18, bob: 0.08, spin: 2.2 };
// One 128 px picture for all ten materials: plain white and stone layers (top left), sawn rings (top right), bark (middle), split grain (bottom)
let atlas = null, setM = null;
const atlasMap = () => atlas ??= K.paint(128, 128, (g) => {
  const zone = (x, y, w, h, c, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = c; g.fillRect(x, y, w, h); g.lineCap = 'round'; fn?.(); g.restore(); }, stroke = (a, b, y, bend, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a, y); g.quadraticCurveTo((a + b) / 2, y + bend * 2, b, y); g.stroke(); };
  zone(0, 0, 64, 16, '#ffffff');
  zone(0, 16, 64, 48, '#fdf3dc', () => { for (const [y, h] of [[27, 9], [47, 5]]) { g.fillStyle = '#cbd7f0'; g.beginPath(); g.moveTo(-4, y); g.bezierCurveTo(20, y - 5, 40, y + 5, 68, y); g.lineTo(68, y + h); g.bezierCurveTo(40, y + h + 4, 20, y + h - 4, -4, y + h); g.fill(); } });
  zone(64, 0, 64, 64, '#f8dca2', () => { for (const [r, c] of [[23, '#cf8a43'], [18.5, '#f8dca2'], [10.5, '#cf8a43'], [6.2, '#f8dca2']]) K.oval(g, 97, 32.5, r, r * 0.96, c); });
  zone(0, 64, 128, 40, '#ffffff', () => { for (const [y, a, b, k] of [[71, 5, 122, -1.4], [83, 3, 50, 1.2], [83, 66, 125, 1.2], [95, 8, 120, 1.6]]) { const e = [[], []]; for (let i = 0; i <= 16; i++) { const t = i / 16, h = 2.1 * Math.pow(Math.sin(Math.PI * clamp(t, 0.001, 0.999)), 0.3), x = mix(a, b, t), c = y + k * Math.sin(t * Math.PI * 1.5); e[0].push([x, c - h]); e[1].unshift([x, c + h]); } K.poly(g, [...e[0], ...e[1]], '#8a6350'); } });
  zone(0, 104, 128, 24, '#f3cd8c', () => { for (const [y, a, b] of [[110, 14, 76], [116.5, 52, 120], [122.5, 8, 60]]) stroke(a, b, y, -0.8, 2, '#dca25c'); });
});
export const setMat = () => setM ??= K.mat('#ffffff', { finish: 'matte', map: atlasMap(), vertexColors: true });
// uv helpers, 0..1 inside a zone of the picture
const zoneUV = (x0, x1, y0, y1) => (u, v) => [mix(x0, x1, clamp(u, 0, 1)) / 128, 1 - mix(y1, y0, clamp(v, 0, 1)) / 128];
export const UV = { plain: () => [0.2, 0.95], layer: zoneUV(2, 62, 18, 62), bark: zoneUV(1, 127, 66, 102), grain: zoneUV(2, 126, 106, 126), ring: (u, v) => [0.75 + clamp(u, -1, 1) * 0.235, 0.75 + clamp(v, -1, 1) * 0.235] };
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
// Flat designed planes with worn edges: cut a solid out of planes, pull every face in by `w`, bridge the gaps with bevels.
// planes: [nx, ny, nz, distance from c, colour, kind]. round: one more step across each bevel
function chipped(planes, c, w, round) {
  const F = planes.map(([x, y, z, d, col, kind]) => ({ n: V3(x, y, z).normalize(), d, col: lin(col), kind, v: [] })), vs = [], m = new THREE.Matrix3();
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) for (let k = j + 1; k < F.length; k++) {
    const [a, b, e] = [F[i], F[j], F[k]]; m.set(a.n.x, a.n.y, a.n.z, b.n.x, b.n.y, b.n.z, e.n.x, e.n.y, e.n.z); if (Math.abs(m.determinant()) < 1e-6) continue;
    const p = V3(a.d, b.d, e.d).applyMatrix3(m.clone().invert()); if (F.some((f) => f.n.dot(p) > f.d + 1e-6)) continue; const o = { p, f: [i, j, k], at: {} }; vs.push(o); a.v.push(o); b.v.push(o); e.v.push(o);
  }
  const pos = [], nor = [], col = [], uv = [], idx = []; const put = (p, n, q, t = UV.plain()) => { pos.push(p.x + c[0], p.y + c[1], p.z + c[2]); nor.push(n.x, n.y, n.z); col.push(...q); uv.push(...t); return pos.length / 3 - 1; };
  const tri = (a, b, d) => { const A = V3().fromArray(pos, a * 3), n = V3().fromArray(pos, b * 3).sub(A).cross(V3().fromArray(pos, d * 3).sub(A)); n.dot(V3().fromArray(nor, a * 3).add(V3().fromArray(nor, b * 3)).add(V3().fromArray(nor, d * 3))) < 0 ? idx.push(a, d, b) : idx.push(a, b, d); };
  const wear = (q) => q.map((x) => Math.min(1, x * 1.16 + 0.03)), EDGE = lin('#dfe6f4');
  F.forEach((f, fi) => {
    if (f.v.length < 3) { console.warn('stone: plane ' + fi + ' cuts nothing'); return; }
    const ux = V3(0.01, 1, 0.02).cross(f.n).normalize(), uy = f.n.clone().cross(ux), mid = f.v.reduce((a, q) => a.add(q.p), V3()).divideScalar(f.v.length); f.v.sort((a, b) => Math.atan2(a.p.clone().sub(mid).dot(uy), a.p.clone().sub(mid).dot(ux)) - Math.atan2(b.p.clone().sub(mid).dot(uy), b.p.clone().sub(mid).dot(ux)));
    const n = f.v.length, I = f.v.map((q, i) => { const a = f.v[(i + n - 1) % n].p.clone().sub(q.p).normalize(), b = f.v[(i + 1) % n].p.clone().sub(q.p).normalize(); return q.p.clone().add(a.add(b).multiplyScalar(w / a.clone().cross(f.v[(i + 1) % n].p.clone().sub(q.p).normalize()).length())); });
    f.v.forEach((q, i) => { const b = f.v[(i + 1) % n]; if (I[(i + 1) % n].clone().sub(I[i]).dot(b.p.clone().sub(q.p)) < 0) console.warn(`stone: face ${fi} has an edge too short for its bevel`); });
    let lo = 9, hi = -9, l2 = 9, h2 = -9; for (const q of I) { lo = Math.min(lo, q.dot(uy)); hi = Math.max(hi, q.dot(uy)); l2 = Math.min(l2, q.dot(ux)); h2 = Math.max(h2, q.dot(ux)); }
    const ids = I.map((q) => put(q, f.n, f.kind === 'layer' ? [1, 1, 1] : f.col.map((x) => x * mix(0.88, 1.03, sstep(-0.16, 0.08, q.y))), f.kind === 'layer' ? UV.layer((q.dot(ux) - l2) / (h2 - l2), (q.dot(uy) - lo) / (hi - lo)) : UV.plain())); for (let i = 1; i < n - 1; i++) tri(ids[0], ids[i], ids[i + 1]);
    f.v.forEach((q, i) => { q.at[fi] = { p: I[i], c: wear(f.kind === 'layer' ? lin('#fbf3e0') : f.col).map((x) => x * mix(0.8, 1, sstep(-0.16, 0.06, q.p.y))) }; });
  });
  const midOf = (a, b, corner, n1, n2) => { const n = n1.clone().add(n2).normalize(); return { p: a.p.clone().add(b.p).multiplyScalar(0.5).lerp(corner, 0.24), n, c: a.c.map((x, i) => mix((x + b.c[i]) / 2, EDGE[i], 0.25)) }; };
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) { // edges
    const s = vs[i].f.filter((q) => vs[j].f.includes(q)); if (s.length < 2) continue; const [f, g] = s, A = vs[i], B = vs[j], q = (o, z) => put(o.at[z].p, F[z].n, o.at[z].c), a = q(A, f), b = q(B, f), d = q(B, g), e = q(A, g);
    if (!round) { tri(a, b, d); tri(a, d, e); continue; }
    const proj = (o) => { const dir = B.p.clone().sub(A.p).normalize(); return A.p.clone().addScaledVector(dir, o.at[f].p.clone().add(o.at[g].p).multiplyScalar(0.5).sub(A.p).dot(dir)); };
    const mA = midOf(A.at[f], A.at[g], proj(A), F[f].n, F[g].n), mB = midOf(B.at[f], B.at[g], proj(B), F[f].n, F[g].n), x = put(mA.p, mA.n, mA.c), y = put(mB.p, mB.n, mB.c); tri(a, b, y); tri(a, y, x); tri(x, y, d); tri(x, d, e); (A.m ??= {})[f + '_' + g] = mA; (B.m ??= {})[f + '_' + g] = mB;
  }
  for (const o of vs) { // corners
    const n = o.f.reduce((a, q) => a.add(F[q].n), V3()).normalize(), ids = o.f.map((q) => put(o.at[q].p, F[q].n, o.at[q].c)); if (!round) { tri(...ids); continue; }
    const cc = o.f.reduce((a, q) => a.add(o.at[q].p), V3()).divideScalar(3).lerp(o.p, 0.3), h = put(cc, n, o.at[o.f[0]].c.map((_, i) => mix(o.f.reduce((a, q) => a + o.at[q].c[i], 0) / 3, EDGE[i], 0.25)));
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, k = o.m[o.f[i] + '_' + o.f[j]] || o.m[o.f[j] + '_' + o.f[i]], e = put(k.p, k.n, k.c); tri(h, ids[i], e); tri(h, e, ids[j]); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(idx); g.userData.F = F; g.userData.c = c; return g;
}
const BLUE = '#7690cb', DEEP = '#667cb8', WARM = '#dccfb4', MID = '#8aa3d8', PALE = '#ffffff';
const BIG = [ // tuned so that every edge is long enough for its bevel
  [-0.117, 0.999, 0.043, 0.214, WARM], [0.659, 0.5, 0.599, 0.201, PALE, 'layer'], [-0.192, 0.218, 0.996, 0.226, BLUE], [-0.897, 0.152, 0.423, 0.291, MID], [-0.798, 0.049, -0.621, 0.281, DEEP],
  [-0.681, 0.799, 0.148, 0.263, WARM], [1.001, -0.002, -0.256, 0.309, BLUE], [0.097, 0.12, -0.994, 0.225, BLUE], [0.365, 0.8, -0.592, 0.238, MID], [0.015, -1.007, -0.006, 0.201, MID],
  [0.042, -0.793, 0.613, 0.234, DEEP], [0.758, -0.719, -0.106, 0.302, DEEP], [-0.747, -0.703, -0.086, 0.3, DEEP]];
const CHIP = [[-0.1, 0.8, 0.6, 0.082, PALE, 'layer'], [0.15, -0.05, 1, 0.1, BLUE], [0.95, 0.15, 0.2, 0.115, MID], [-0.95, 0.2, 0.25, 0.125, MID], [0, 0.1, -1, 0.09, DEEP], [0, -1, 0.05, 0.085, MID]];
function mossGeo(big, dir, size) { // a thick soft dab, wrapped over the edge it grows on: found by looking out from the middle of the stone
  const { F, c } = big.userData, D = V3(...dir).normalize(), A = K.Y.clone().cross(D).normalize(), B = D.clone().cross(A), q = V3();
  const g = K.skinGrid(12, 3, (u, v) => { const a = u * TAU, j = Math.round(v * 3), r = size * (1 + 0.16 * Math.sin(a * 3 + 0.4)) * [1, 0.98, 0.66, 0.01][j]; q.copy(D).addScaledVector(A, Math.cos(a) * r * 1.25).addScaledVector(B, Math.sin(a) * r).normalize(); let R = 9; for (const f of F) { const k = f.n.dot(q); if (k > 0.01) R = Math.min(R, f.d / k); } return q.clone().multiplyScalar(R + [-0.02, 0.008, 0.016, 0.014][j]).add(V3(...c)); });
  return dye(g, SET.green, (x, y, z, nx, ny, nz) => mix(0.74, 1.03, sstep(0.35, 0.95, nx * D.x + ny * D.y + nz * D.z)));
}
let geo = null;
export function stoneGeo() {
  if (geo) return geo; const big = chipped(BIG, [0.03, 0.2, -0.05], 0.022, true), chip = K.place(chipped(CHIP, [0, 0, 0], 0.014, false), { p: [0.03, 0.088, 0.165], r: [0, 0.12, -0.04] }), rocks = K.merge([big, chip]);
  return (geo = K.merge([rocks, tie(big, { x: -0.1, w: 0.042, at: 0.55, sides: 13 }), mossGeo(big, [0.42, 0.95, -0.42], 0.42)]));
}
export const makeStone = () => pickup('satchel_stone', stoneGeo(), [0.18, 0.4, 0.05]);

export default {
  id: 'satchel_stone', label: 'Stone', family: 'Items', old: 'satchel_stone',
  blurb: 'A chipped blue-grey boulder with a warm worn top, split open to show its cream and pale blue layers. The chip that broke off sits beside a red scarf-cloth tie, and there is a dab of moss on top.',
  build: makeStone, anims: ['idle'], animate: floatIdle, hitbox: SENSOR,
  views: [
    { label: 'In the field', build: makeStone, animate: floatIdle, anims: ['idle'], ground: 'grass' },
    { label: 'Dropped', build: () => buildDrop(makeStone), animate: animDrop, anims: ['drop'], ground: 'grass' },
  ],
  notes: 'THE SET. What makes a satchel material a satchel material, for the other eight too (code: the first half of satchel_stone.js): '
    + '(1) one strip of red scarf cloth with a yellow stripe near each end, knotted once, made by tie(geo, { x, w, at }), which fits itself round any shape. Feather, bone, shell and scrap metal are tied like Wood; cloth is a folded bolt with it; goo and spark dust go in a small jar with it over the lid; the gem wears it round the waist. '
    + '(2) Size: about 0.65 m wide and 0.45 m tall, bottom at 0, long side along X. (3) Two main colours of its own, light against dark, and at most one leaf or moss green accent. '
    + '(4) Float 0.18 m, bob 0.08 m, spin 2.2 rad/s, as in the game now, over a plain soft shadow. (5) One cream glint for 0.6 s every 1.9 s near the top (joint "glint"); it replaces the flat coloured sparkle ring. (6) One shared 128 px picture and one material for all, so the bodies can be batched; the glint is the second draw call. '
    + 'IN THE GAME. The joint "spin" (rest y 0.18) is the node Collectible looks up. No other node is looked up by name. The mesh is satchel_stone_body. '
    + 'matMesh() is also used small on the Satchel Bench: use the exported geometry there, without the glint. The count prop changes only the number collected, not the look, as before. The sensor is unchanged: radius 0.55, height 0.9. The drop animation is a preview: the game moves drops itself; the squash on landing and the shrink into the satchel would need adding there.',
};
