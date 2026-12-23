// Berry Tart, the meadow's pet treat: a paw-shaped bun with berry jam in the pads and a daisy piped on top. A paw print says "for a
// pet" at any size. It leans back on its own plump belly, toes
// up, so the print faces the player instead of lying flat in the grass.
// treat({ ... }) is a recipe: the same bun takes another region's jam, dough and topper (see `notes`).
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, TAU, clamp, mix, sstep } = K;
export const MEADOW = { crust: '#a8551c', dough: '#e8952f', top: '#ffc964', crumb: '#fff2c6', crumbLo: '#ffd98e', jam: '#d40f45', jamLo: '#8e0a36', jamHi: '#f5325f', topper: 'daisy' };
const rgb = (c) => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, blend = (a, b, t) => { const A = rgb(a), B = rgb(b); return A.map((x, i) => mix(x, B[i], t)); };
const flat = (g, c) => K.tint(g, () => rgb(c));

// ---------- the bun. Made lying flat (toes to -Z, print up), then tipped back by TILT. Clay-like: puffy pads that melt together.
// Its skin is one grid of rays from the middle, with columns laid on the toes and on the creases between them, so few triangles do.
const TILT = 0.6, DROP = 0.066, HEEL = [0, 0.045, 0.066, 0.136, 0.058, 0.098], MIDL = [0, 0.032, -0.03, 0.11, 0.052, 0.09];
const TOES = [[-0.13, 0.05, -0.026, 0.45], [-0.054, 0.056, -0.11, 0.15], [0.054, 0.056, -0.11, -0.15], [0.13, 0.05, -0.026, -0.45]]; // x, y, z, turn
const DN = [0, -Math.cos(TILT), Math.sin(TILT)]; // straight down, in the bun's own frame
const BLOBS = [[...HEEL, 0.02], [...MIDL, 0.03], ...TOES.map(([x, y, z]) => [x, y + 0.002, z, 0.058, 0.06, 0.062, 0.01]), [0, 0.03 + DN[1] * 0.05, -0.02 + DN[2] * 0.05, 0.138, 0.08, 0.1, 0.03]]; // the last one is the belly
function clay(x, y, z) {
  let d = 9; for (const [a, b, c, rx, ry, rz, k] of BLOBS) { const X = x - a, Y = y - b, Z = z - c, k0 = Math.hypot(X / rx, Y / ry, Z / rz), k1 = Math.hypot(X / rx / rx, Y / ry / ry, Z / rz / rz), e = k1 < 1e-9 ? -0.05 : (k0 * (k0 - 1)) / k1, h = Math.max(k - Math.abs(e - d), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
  return Math.max(d, -(y * -DN[1] + z * -DN[2] + DROP)); // flat where it stands
}
const HALF = [0, 17, 34, 50, 63, 71, 84, 99, 113, 125, 131, 142, 154, 167, 180], COLS = [...HALF, ...HALF.slice(1, -1).reverse().map((a) => 360 - a)], RINGS = [0, 26, 48, 67, 85, 101, 122, 150, 180];
function bunGeo() {
  const n = COLS.length, P = [], I = [], O = [0, 0.042, -0.012];
  const ray = (c, p) => { // out along a flattened ball, then back in to the skin
    const a = c * Math.PI / 180, q = p * Math.PI / 180, d = V3(Math.sin(a) * Math.sin(q), Math.cos(q) * 0.42, Math.cos(a) * Math.sin(q)).normalize(); let r = 0.3; const f = (t) => clay(O[0] + d.x * t, O[1] + d.y * t, O[2] + d.z * t); while (r > 0.005 && f(r) > 0) r -= 0.004; let lo = r, hi = r + 0.004; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; f(m) < 0 ? (lo = m) : (hi = m); }
    return [O[0] + d.x * lo, O[1] + d.y * lo, O[2] + d.z * lo];
  };
  // down to the widest line it follows the clay; below that it tucks in to a round base standing on the floor
  const S = Math.sin(TILT), CO = Math.cos(TILT), base = COLS.map((c) => { const a = c * Math.PI / 180, z = 0.03 + Math.cos(a) * 0.088; return [Math.sin(a) * 0.12, -DROP * CO + z * S, DROP * S + z * CO]; });
  for (const p of RINGS) COLS.forEach((c, i) => {
    if (p < 110) return P.push(...ray(c, p)); if (p === 180) return P.push(0, -DROP * CO + 0.03 * S, DROP * S + 0.03 * CO); if (p === 150) return P.push(...base[i]);
    const e = ray(c, 101), b = base[i], m = [0, 1, 2].map((k) => mix(e[k], b[k], 0.6)), a = c * Math.PI / 180; m[0] += Math.sin(a) * 0.012; m[2] += Math.cos(a) * 0.012; const up = Math.max(0, 0.008 - (m[1] * CO - m[2] * S + DROP)); return P.push(m[0], m[1] + CO * up, m[2] - S * up);
  });
  for (let j = 0; j < RINGS.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; if (j < RINGS.length - 2) I.push(a, a + n, b + n); if (j) I.push(a, b + n, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I); return K.smooth(g);
}
// how high the bun is at (x, z), from above or from below
function probe(geos) { const l = geos.map((g) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.updateMatrixWorld(true); return m; }), rc = new THREE.Raycaster(); return (x, z, below = false) => { rc.set(V3(x, below ? -1 : 1, z), V3(0, below ? 1 : -1, 0)); const h = rc.intersectObjects(l, false)[0]; return h ? h.point.y : null; }; }

// ---------- jam: a glossy pillow filling each pad. shape(a) = outline
const oval = (rx, rz, turn) => (a) => { const x = Math.sin(a) * rx, z = Math.cos(a) * rz, c = Math.cos(turn), s = Math.sin(turn); return [x * c + z * s, -x * s + z * c]; };
const PAD = (a) => { const f = -Math.cos(a); // the big pad: a soft triangle, point to the toes, two bumps at the heel
  const r = 0.076 * (1 + 0.1 * Math.cos(3 * (a - Math.PI)) - 0.07 * Math.max(0, -f) ** 6); return [Math.sin(a) * r * 1.16, Math.cos(a) * r * 0.88]; };
const PADS = [[0, 0.07, PAD, 20, 0.02], ...TOES.map(([x, , z, t]) => [x * 0.99, z + 0.004, oval(0.034, 0.041, t), 12, 0.018])];
function jamGeo(top, C) {
  return K.merge(PADS.map(([cx, cz, shape, n, lift]) => {
    const rings = n > 10 ? [1, 0.84, 0.45] : [1, 0.87], P = [], I = [], CO = []; let hm = 0;
    const lo = rgb(C.jamLo), hi = rgb(C.jam), hh = rgb(C.jamHi), H0 = top(cx, cz);
    for (const r of rings) for (let i = 0; i < n; i++) { const [x, z] = shape(i / n * TAU), X = cx + x * r, Z = cz + z * r, h = top(X, Z) ?? H0; P.push(X, h + (r === 1 ? -0.012 : lift * Math.sqrt(1 - r * r) + 0.003), Z); const c = r === 1 ? lo : r > 0.7 ? hi : hi.map((q, k) => mix(q, hh[k], 0.35)); CO.push(...c); hm = Math.max(hm, h); }
    P.push(cx, H0 + lift + 0.003, cz); CO.push(...hi.map((q, k) => mix(q, hh[k], 0.6)));
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; I.push(a, b, b + n, a, b + n, a + n); } const e = (rings.length - 1) * n; for (let i = 0; i < n; i++) I.push(e + i, e + (i + 1) % n, e + n);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(e + n) < 0) { K.flip(g); g.computeVertexNormals(); } return g;
  }));
}
// ---------- toppers: one small icing shape on the big pad, about 0.09 m across, lying on y = 0 and facing up
const TOPPERS = {
  daisy() { // five fat petals and a yellow button
    const n = 20, P = [0, 0.012, 0], I = [], R = (a) => 0.054 * (0.42 + 0.58 * Math.pow(Math.abs(Math.cos(a * 2.5)), 0.8));
    for (const [k, y] of [[0.62, 0.018], [1, 0.005], [0.98, -0.012]]) for (let i = 0; i < n; i++) { const a = i / n * TAU, r = R(a) * k; P.push(Math.sin(a) * r, y - (k === 0.62 ? 0.008 * (1 - Math.abs(Math.cos(a * 2.5))) : 0), Math.cos(a) * r); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(0, 1 + i, 1 + j); for (let k = 0; k < 2; k++) { const a = 1 + k * n + i, b = 1 + k * n + j; I.push(a, a + n, b + n, a, b + n, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setIndex(I); g.computeVertexNormals();
    const b = K.lathe([[0.018, 0.004], [0.0165, 0.02], [0, 0.028]], { seg: 8, smoothing: 1 });
    return K.merge([K.tint(g, (x, y) => blend('#e9d2c0', '#fffaf0', sstep(-0.006, 0.012, y))), flat(b, '#ffc931')]);
  },
};

// ---------- bites. A bite is an upright wall of round teeth, centred outside the bun: everything nearer than edge(a) is gone
const BITES = [
  { c: [0.235, -0.07], r: 0.165, n: 6.4, ph: 0.2 },
  { c: [0.2, 0.09], r: 0.2, n: 8, ph: 0.3 },
];
const edge = (b, a) => b.r * (1 + 0.19 * (Math.abs(Math.cos((a * b.n) / 2 + b.ph)) - 0.6));
const inside = (b, x, z) => { const dx = x - b.c[0], dz = z - b.c[1]; return Math.hypot(dx, dz) - edge(b, Math.atan2(dx, dz)); }; // below 0 = eaten
function clip(g, b) { // cut a mesh along the bite, splitting the triangles it crosses
  g = g.index ? g.toNonIndexed() : g; const names = Object.keys(g.attributes), out = Object.fromEntries(names.map((n) => [n, []])), p = g.attributes.position;
  const vert = (i) => { const o = {}; for (const n of names) { const a = g.attributes[n]; o[n] = Array.from({ length: a.itemSize }, (_, c) => a.getComponent(i, c)); } o.d = inside(b, p.getX(i), p.getZ(i)); return o; };
  const cut = (u, v) => { let lo = 0, hi = 1; const at = (t) => { const o = {}; for (const n of names) o[n] = u[n].map((x, c) => mix(x, v[n][c], t)); return o; }; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2, q = at(m).position; (inside(b, q[0], q[2]) < 0) === (u.d < 0) ? (lo = m) : (hi = m); } return { ...at((lo + hi) / 2), d: 0 }; };
  for (let i = 0; i < p.count; i += 3) { const T = [vert(i), vert(i + 1), vert(i + 2)], K2 = []; for (let k = 0; k < 3; k++) { const u = T[k], v = T[(k + 1) % 3]; if (u.d >= 0) K2.push(u); if (u.d < 0 !== v.d < 0) K2.push(cut(u, v)); } for (let k = 1; k + 1 < K2.length; k++) for (const q of [K2[0], K2[k], K2[k + 1]]) for (const n of names) out[n].push(...q[n]); }
  const h = new THREE.BufferGeometry(); for (const n of names) h.setAttribute(n, new THREE.Float32BufferAttribute(out[n], g.attributes[n].itemSize)); return K.weld(h);
}
function wall(b, k, top, topJam, C) { // the cut face: crust, pale crumb, crust, and the jam where the bite went through a pad
  const N = 36, [cx, cz] = b.c, aim = Math.atan2(-cx, 0.02 - cz), ang = (i) => aim + (i / N - 0.5) * 3.4;
  const at = (a) => { const r = edge(b, a), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; for (let q = 0; q < k; q++) if (inside(BITES[q], x, z) < 0) return null; const t = top(x, z), lo = top(x, z, true); return t === null || lo === null || t - lo < 0.002 ? null : { x, z, t, lo, j: Math.max(t, topJam(x, z) ?? t) }; };
  const P = [], CO = [], I = [], put = (q, y, c) => { P.push(q.x, y, q.z); CO.push(...rgb(c)); return P.length / 3 - 1; };
  for (let i = 0; i < N; i++) { const l = [at(ang(i)), at(ang(i + 1))]; if (!l[0] && !l[1]) continue;
    if (!l[0] || !l[1]) { let ok = l[0] ? ang(i) : ang(i + 1), no = l[0] ? ang(i + 1) : ang(i), hit = l[0] || l[1]; for (let q = 0; q < 14; q++) { const m = (ok + no) / 2, h = at(m); if (h) { ok = m; hit = h; } else no = m; } l[l[0] ? 1 : 0] = hit; } // run right up to the end of the cut
    const y = l.map((q) => { const h = q.t - q.lo, e = Math.min(0.012, h * 0.25); return [[q.lo, C.crust], [q.lo + e, C.dough], [q.lo + e, C.crumbLo], [mix(q.lo, q.t, 0.55), C.crumb], [q.t - e, C.crumb], [q.t - e, C.dough], [q.t, C.dough], [q.t, C.jamLo], [q.j, C.jam]]; });
    for (const [u, v] of [[0, 1], [2, 3], [3, 4], [5, 6], [7, 8]]) { if (u === 7 && y[0][8][0] - y[0][7][0] < 1e-4 && y[1][8][0] - y[1][7][0] < 1e-4) continue; const A = put(l[0], ...y[0][u]), B = put(l[1], ...y[1][u]), D = put(l[1], ...y[1][v]), E = put(l[0], ...y[0][v]); I.push(A, B, D, A, D, E); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(P.length / 3 * 2).fill(0), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I); g.computeVertexNormals();
  const nx = g.attributes.normal, mid = Math.floor(P.length / 6), d = nx.getX(mid) * (cx - P[mid * 3]) + nx.getZ(mid) * (cz - P[mid * 3 + 2]); if (d < 0) { K.flip(g); } return K.smooth(g);
}

// ---------- the treat. joints: spin (the node the game looks for) > bun
let CACHE = new Map();
function parts(C) {
  const id = JSON.stringify(C); if (CACHE.has(id)) return CACHE.get(id);
  const bun = bunGeo(), top = probe([bun]);
  // baked: pale and golden on top, toasted round the edge, brown underneath
  K.tint(bun, (x, y, z, nx, ny, nz) => { const h = y * -DN[1] + z * -DN[2] + DROP; let c = blend(C.crust, C.dough, sstep(-0.55, 0.35, ny)); c = c.map((q, i) => mix(q, rgb(C.top)[i], sstep(0.25, 0.92, ny))); return c.map((q, i) => mix(rgb(C.crust)[i] * 0.9, q, 0.35 + 0.65 * sstep(0, 0.06, h))); });
  const jam = jamGeo(top, C), topJam = probe([jam]);
  // press the dough down a little under the jam, so it never shows through
  const q = bun.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i); if (q.getY(i) > 0.03 && PADS.some(([cx, cz, shape]) => { const a = Math.atan2(x - cx, z - cz), [u, v] = shape(a); return Math.hypot(x - cx, z - cz) < Math.hypot(u, v) * 0.97; })) q.setY(i, q.getY(i) - 0.011); }
  // the topper lies on the jam, tipped with it
  const [px, pz] = [0, 0.072], y0 = topJam(px, pz), yb = topJam(px, pz - 0.035) ?? y0, yf = topJam(px, pz + 0.035) ?? y0, icing = K.place(TOPPERS[C.topper](), { p: [px, y0 - 0.004, pz], r: [Math.atan2(yb - yf, 0.07), 0.3, 0] });
  const o = { bun, jam, icing, top, topJam }; CACHE.set(id, o); return o;
}
export function treat({ states = false, ...style } = {}) {
  const C = { ...MEADOW, ...style }, M = new K.Model('pal_treat'), { bun, jam, icing, top, topJam } = parts(C); M.joint('spin', null, [0, 0.22, 0]); M.joint('bun', 'spin', [0, -0.22, 0]);
  const dough = K.mat('#ffffff', { finish: 'satin', spec: 0.1, sharp: 16, rim: 0.12 }), gloss = K.mat('#ffffff', { finish: 'gloss', spec: 0.55, sharp: 46, env: 0.07 }), crumb = K.mat('#ffffff', { finish: 'matte', emissive: '#ffd890', glow: 0.22 });
  const layer = (n, a, b, c, w) => { const j = M.joint('state' + n, 'bun'), tip = (g) => K.place(g, { p: [0, DROP, 0], r: [TILT, 0, 0] }); M.add(tip(K.merge([a, c])), dough, j, { name: 'bunAndIcing' }); if (w) M.add(tip(K.merge(w)), crumb, j, { name: 'bite' }); if (b.attributes.position.count) M.add(tip(b.clone()), gloss, j, { name: 'jam' }); };
  layer(0, bun, jam, icing);
  if (states) {
    const cut = (g, n) => BITES.slice(0, n).reduce((q, b) => clip(q, b), g);
    for (let n = 1; n <= BITES.length; n++) { const w = []; for (let k = 0; k < n; k++) { let q = wall(BITES[k], k, top, topJam, C); for (let m = k + 1; m < n; m++) q = clip(q, BITES[m]); w.push(q); } layer(n, cut(bun, n), cut(jam, n), cut(icing, n), w); }
    for (let i = 0; i < 9; i++) M.add(flat(K.lumpy(new THREE.IcosahedronGeometry(0.013 + (i % 3) * 0.005, 0), (v) => { v.y *= 0.7; v.x *= 1.2; }), i % 3 === 2 ? C.dough : i === 4 ? C.jam : C.crumb), dough, M.joint('crumb' + i), { name: 'crumbMesh' + i });
    show(M.J, 0); for (let i = 0; i < 9; i++) M.J['crumb' + i].removeFromParent();
  }
  return M.root;
}
// only the state you see is in the scene, so the rest cost nothing
function show(J, s) { for (let i = 0; i <= BITES.length; i++) { const o = J['state' + i]; if (!o) continue; if (i === s && !o.parent) J.bun.add(o); else if (i !== s) o.removeFromParent(); } }

// ---------- 0: on the ground. It rests, as the game's prop does, with a tiny fresh-baked wobble
const LOOP = 4, BITE = [0.6, 1.25, 1.9];
function animate(g, t, { anim = 'idle' } = {}) {
  const J = g.userData.model.rest(), b = K.wave(t, 0.4) * 0.012; J.bun.scale.set(1 - b * 0.5, 1 + b, 1 - b * 0.5);
  if (!J.state1) return; show(J, 0); for (let i = 0; i < 9; i++) J['crumb' + i].removeFromParent(); if (anim !== 'eaten') return;
  const u = ((t % LOOP) + LOOP) % LOOP; let s = 0; for (const q of BITE) if (u >= q) s++; const back = u > 3.35;
  show(J, back ? 0 : s); const last = s ? u - BITE[s - 1] : 9, jolt = Math.exp(-last * 9) * Math.sin(Math.min(last * 26, 30)); J.bun.rotation.z = jolt * 0.12 * (s % 2 ? 1 : -1); J.bun.scale.set(1 + jolt * 0.08, 1 - jolt * 0.12, 1 + jolt * 0.08);
  if (back) J.bun.scale.multiplyScalar(Math.max(0.001, 1 - Math.exp(-(u - 3.35) * 11) * Math.cos((u - 3.35) * 20)));
  const out = 1 - sstep(3.05, 3.3, u); if (back) return;
  for (let i = 0; i < 9; i++) { const k = (i / 3) | 0, q = u - BITE[k], j = J['crumb' + i]; if (q < 0) continue; const f = Math.min(q, 0.4), a = [1.9, 1.1, 2.6, 1.2, 0.5, 1.9, -0.9, 0.2, -2.0][i], x0 = [0.11, 0.09, -0.06][k], z0 = [-0.07, 0.03, 0.02][k], d = f * (0.24 + (i % 3) * 0.16); j.position.set(x0 + Math.sin(a) * d, Math.max(0.009, 0.13 + q * 0.7 - q * q * 3.2), z0 + Math.cos(a) * d); j.rotation.set(f * 8, i, 0); j.scale.setScalar(Math.max(0.001, out)); g.add(j); }
}

// ---------- 1: in Pip's hand, lying on his mitten and tipped up to show the paw
const qh = new THREE.Quaternion(), qg = new THREE.Quaternion(), at = V3();
function buildHeld() { const pip = makePip(), g = new THREE.Group(), a = treat(); pip.J.handR.add(a); g.add(pip.root); g.userData.pip = pip; g.userData.item = a; animateHeld(g, 0, { dt: 9 }); return g; }
function animateHeld(g, t, { dt }) {
  const { pip, item } = g.userData; pip.pose(t, 'hold', dt); g.updateWorldMatrix(true, true); pip.J.handR.getWorldQuaternion(qh).invert(); g.getWorldQuaternion(qg);
  item.quaternion.copy(qh).multiply(qg).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.12, 0))); item.position.copy(at.set(0, 0.108, 0.03).applyQuaternion(qg).applyQuaternion(qh));
}

export default {
  id: 'pal_treat_meadow', label: 'Berry Tart', family: 'Food',
  blurb: 'A puffy baked bun in the shape of a paw print, with berry jam in the pads and an icing daisy for the meadow. It leans back with its toes up, so you can read the paw from where the camera stands.',
  build: () => treat(), animate, anims: ['idle'],
  hitbox: [{ type: 'cylinder', size: [0.18, 0.22], pos: [0, 0, 0], note: 'the tossed prop. The game uses a ball of radius 0.22 today' }],
  views: [
    { label: 'On the ground', build: () => treat({ states: true }), animate, anims: ['idle', 'eaten'] },
    { label: "In Pip's hand", build: buildHeld, animate: animateHeld, anims: ['idle'], hitbox: [] },
  ],
  notes: 'Prop: `spin` (y 0.22) is the node PhysProp looks up, as before. Physics is a ball of radius 0.22 there; a cylinder fits better. Family: every region already has its own treat (Star Cube, Fish Biscuit, Cog Cookie and so on). Keep the paw bun, its size and `spin`, and change three things: treat({ jam, jamLo, jamHi }) for the filling, { crust, dough, top } for the bake, and one icing shape added to TOPPERS and named in { topper }. The paw then always says "pet treat", and the colour and topper say which region. The bitten states and crumbs exist only with treat({ states: true }); the game destroys the treat at the mouth today.',
};
