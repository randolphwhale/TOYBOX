// Fishing Pond: a natural pond in a grassy bank ringed with river stones, a stubby plank jetty to fish from, and fat fish shadows circling below.
import { Model, THREE, V3, M, TAU, clamp, mix, sstep, rng, skinGrid, tube, ball, rbox, loft, lathe, mats, shiftUV } from '../worldkit.js';
import { poolWater, tickWater, zoneBoxes } from './_water.js';
import { shiny, stoneMat, dye, riverStone, tuft, bloom, wrap } from './_homeyard.js';

const TOP = 0.24; // water level above the ground
const radius = (o = {}) => clamp((o.size ? o.size[0] : 6) / 2, 1.5, 12);
const wob = (a) => 1 + 0.045 * Math.sin(a * 2 + 0.7) + 0.035 * Math.sin(a * 3 + 2.2) + 0.012 * Math.sin(a * 5); // the shore, a soft lopsided round
const JET = 0; // the jetty stands at the front, angle 0 = +Z
const shore = (R, a) => (R - 0.2) * wob(a);
const outline = (R) => { const n = Math.max(32, Math.round(R * 14)); return Array.from({ length: n }, (_, i) => { const a = -i / n * TAU, r = shore(R, a) + 0.12; return [Math.sin(a) * r, Math.cos(a) * r]; }); };
const jet = (R) => ({ w: 1.1, z0: shore(R, 0) + 0.5, z1: shore(R, 0) - Math.min(1.25, R * 0.5), y: 0.4 }); // planks run from z0 (land) out to z1 (over the water)

const C3 = (h) => new THREE.Color(h);
function shadowFish(m, name, L, mat) { // a flat dark fish seen from above, nose +Z. swim() bends it, strongest at the tail
  const n = m.node(name), H = L * 0.215, half = new THREE.SplineCurve([[0.5, 0], [0.48, 0.36], [0.4, 0.72], [0.26, 0.96], [0.12, 1], [0.03, 1.2], [-0.05, 1.5], [-0.1, 1.2], [-0.13, 0.76], [-0.24, 0.46], [-0.34, 0.26], [-0.42, 0.62], [-0.52, 1.0], [-0.55, 0.92]].map((q) => new THREE.Vector2(...q))).getPoints(30).map((q) => [q.x, Math.max(0, q.y)]).concat([[-0.55, 0.9], [-0.46, 0]]), pos = [];
  for (let i = 0; i < half.length - 1; i++) for (const s of [1, -1]) { const [a, b] = [half[i], half[i + 1]], q = [[0, Math.max(-0.46, a[0])], [s * a[1], a[0]], [s * b[1], b[0]], [0, Math.max(-0.46, b[0])]]; for (const k of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(q[k][0] * H, 0, q[k][1] * L); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.add(g, mat, { in: n, ao: false, shadow: false }); n.userData.L = L;
}
function swim(node, ph) { const g = node.children[0].geometry, P = g.attributes.position, B = g.userData.rest || (g.userData.rest = P.array.slice()), L = node.userData.L; for (let i = 0; i < P.count; i++) { const z = B[i * 3 + 2] / L, k = 0.5 - z; P.setX(i, B[i * 3] + L * 0.13 * k * k * Math.sin(ph - k * 2.6)); } P.needsUpdate = true; }
function ripple(m, name, mat) { const n = m.node(name); const g = new THREE.RingGeometry(0.86, 1, 36, 1).rotateX(-Math.PI / 2); m.add(g, mat, { in: n, ao: false, shadow: false }); return n; }
function lilyPad(m, mat, n, x, z, r, turn, R) { // round leaf with a notch, rim curled up like a pie tin
  const k = C3(0), A = C3(0x1f9a4c), B = C3(0x6fd447), E = C3(0xc4f06a), S = 16, gap = 0.3, rows = [[0.02, 0.006], [0.45, 0.012], [0.86, 0.016], [1, 0.06], [0.97, 0.03], [0.6, -0.02]], pos = [], idx = [];
  rows.forEach(([q, y]) => { for (let i = 0; i <= S; i++) { const a = gap + i / S * (TAU - 2 * gap), cut = 1 - 0.1 * (i === 0 || i === S ? 1 : 0); pos.push(Math.sin(a) * q * r * cut, y * (r / 0.4), Math.cos(a) * q * r * cut); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + 1, c = a + S + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  m.add(dye(g, (px, py, pz) => { const q = Math.hypot(px, pz) / r, a = Math.atan2(px, pz); return k.copy(A).lerp(B, 0.5 + 0.35 * Math.cos(a * 8) * sstep(0.1, 0.5, q)).lerp(E, 0.8 * sstep(0.88, 0.99, q)); }), mat, { in: n, p: [x, 0, z], r: [0, turn, 0], ao: false });
}
function frog(m, mat, n, p, yaw) { // a small round frog enjoying the sun
  const N = m.node('frog', p, n, [0, yaw, 0]), put = (g, tone, o = {}) => m.add(g, mat, { in: N, tone, ao: false, ...o }), G = 0xb4e02e, k = C3(0);
  put(dye(loft([[0, 0.13, 0.13], [0.05, 0.165, 0.16], [0.13, 0.15, 0.14, 0.01], [0.21, 0.13, 0.11, 0.02], [0.26, 0.06, 0.05, 0.02], [0.27, 0.005, 0.005, 0.02]], { seg: 12, rings: 6, capB: false }), (x, y, z) => k.set(G).lerp(C3(0xfff6d0), sstep(0.08, 0.12, z) * sstep(0.17, 0.12, y))), 0xffffff);
  for (const s of [-1, 1]) { put(ball(0.052, 7, 5), G, { p: [s * 0.075, 0.262, 0.035] }); put(ball(0.038, 7, 5, 1, 1, 0.6), 0xffffff, { p: [s * 0.078, 0.268, 0.07] }); put(ball(0.022, 6, 4, 1, 1.1, 0.6), 0x22213a, { p: [s * 0.076, 0.268, 0.09] }); put(ball(0.022, 6, 4, 1, 0.7, 0.4), 0xff8f9c, { p: [s * 0.1, 0.17, 0.115] });
    put(ball(0.075, 7, 5, 0.8, 0.75, 1.15), 0x9acb22, { p: [s * 0.15, 0.05, -0.03] }); put(ball(0.045, 7, 4, 1, 0.4, 1.3), G, { p: [s * 0.14, 0.018, 0.09] }); }
  put(tube([[-0.055, 0.19, 0.12], [0, 0.17, 0.142], [0.055, 0.19, 0.12]], 0.009, 0.008, { seg: 4, rings: 4 }), 0x4a7a1c);
}
function float(m, mat, n, k = 1, cut = false) { // red and white fishing float
  const put = (g, tone, y = 0, extra = {}) => m.add(g, mat, { in: n, tone, ao: false, s: k, p: [0, y * k, 0], ...extra });
  put(lathe(cut ? [[0, -0.03], [0.116, -0.03, 0], [0.125, 0, 0.01], [0.125, 0.02, 0]] : [[0, -0.13], [0.07, -0.1, 0.03], [0.125, 0, 0.04], [0.125, 0.02, 0]], { seg: 10, steps: 2, cos: -1 }), 0xfffaf0); put(lathe([[0.125, 0.02, 0], [0.12, 0.05, 0.03], [0.06, 0.13, 0.03], [0.035, 0.15, 0.01], [0, 0.15]], { seg: 10, steps: 2, cos: -0.5 }), 0xf23a3a);
  put(lathe([[0.122, 0.0], [0.134, 0.005], [0.134, 0.035], [0.12, 0.04]], { seg: 10, fillet: 0.008, steps: 1 }), 0xfffaf0); put(lathe([[0.024, 0.14], [0.02, 0.27], [0, 0.275]], { seg: 6, fillet: 0.01, steps: 1 }), 0xfffaf0); put(ball(0.038, 8, 6), 0xffd23a, 0.29);
}
export default {
  id: 'home_fishing_spot', label: 'Fishing Pond', family: 'Furniture', size: [6, 0.4, 6],
  build(opts = {}) {
    const m = new Model(), t = M(0xffffff, { rim: 0.22, emissive: 0x9a8a78, glow: 0.09 }), g = shiny(), rm = M(0xf4ffff, { kind: 'glow', opacity: 0.7, side: THREE.DoubleSide }), rings = 2;
    if (opts.marker) { const n = m.node('float', [0, 0.09, 0]); float(m, g, n, 2.6, true); for (let i = 0; i < rings; i++) ripple(m, 'ripple' + i, rm); }
    else {
      const R = radius(opts), rnd = rng(23), J = jet(R), S = Math.max(28, Math.round(R * 11)), k = C3(0), deep = C3(0x0a5fae), mid = C3(0x1aa0d8), sand = C3(0xf2dca0);
      // pond bed: pale sand at the shore, falling away to blue. Painted, because the ground below is flat
      m.add(dye(skinGrid(S, 5, (u, v) => { const a = u * TAU, r = (shore(R, a) + 0.2) * (1 - v * 0.999); return V3(Math.sin(a) * r, 0.02 + 0.09 * sstep(0.2, 0, v), Math.cos(a) * r); }), (x, y, z) => { const e = shore(R, Math.atan2(x, z)) - Math.hypot(x, z); return k.copy(sand).lerp(mid, sstep(-0.05, 0.55, e)).lerp(deep, sstep(0.4, 1.5, e)); }), t, { ao: false, shadow: false });
      // grassy bank: a soft roll of turf that the stones sit in
      const sec = [[0.02, 0.05], [0.0, 0.2], [0.12, 0.29], [0.3, 0.27], [0.47, 0.14], [0.56, 0.0]], turfA = C3(0x35b03a), turfB = C3(0x8ede48);
      m.add(dye(skinGrid(S, sec.length - 1, (u, v) => { const a = u * TAU, [o, y] = sec[Math.round(v * (sec.length - 1))], r = shore(R, a) + o + (o > 0.4 ? 0.05 * Math.sin(a * 7) + 0.03 * Math.sin(a * 11 + 1) : 0); return V3(Math.sin(a) * r, y, Math.cos(a) * r); }), (x, y) => k.copy(turfA).lerp(turfB, sstep(0, 0.27, y))), M(0xffffff, { tex: 'leaves' }), { ao: false });
      // stones, big and small by turns, tilted down towards the water; they part for the jetty
      const sm = stoneMat(), half = Math.asin(clamp((J.w / 2 + 0.12) / shore(R, 0), 0, 1)), arc = TAU - 2 * half, list = []; { let a = half; const sizes = [0.86, 0.6, 0.74, 0.48, 0.8, 0.56]; let i = 0; while (a < half + arc - 0.2 / R) { const w = sizes[i % 6] * (0.92 + rnd() * 0.16), da = w / (R - 0.05); list.push([a + da / 2, w]); a += da; i++; } const f = arc / (a - half); list.forEach((q) => { q[0] = half + (q[0] - half) * f; q[1] *= f; }); }
      list.forEach(([a, w], i) => { const r = shore(R, a) + 0.19 + (rnd() - 0.5) * 0.05, h = 0.26 + w * 0.17 + rnd() * 0.05; m.add(riverStone(w * 1.02, h, 0.42 + w * 0.16, rnd, { seg: 9, rings: 4, pal: [0, 2, 1, 3, 0, 1, 2][i % 7] }), sm, { p: [Math.sin(a) * r, 0.02, Math.cos(a) * r], r: [0.12, a, (rnd() - 0.5) * 0.1] }); });

      const n = Math.round(R * 2); for (let i = 0; i < n; i++) { const a = half + 0.25 + (i + rnd() * 0.5) / n * (arc - 0.4), r = shore(R, a) + 0.5; tuft(m, t, Math.sin(a) * r, Math.cos(a) * r, 0.32, rnd, { n: 3 }); if (i % 3 === 1) { const x = Math.sin(a + 0.09) * (r + 0.02), z = Math.cos(a + 0.09) * (r + 0.02); m.add(tube([[x, 0, z], [x * 1.01, 0.3, z * 1.01]], 0.015, 0.015, { seg: 4, rings: 1, caps: false }), t, { tone: 0x4fb832, ao: false }); bloom(m, t, null, [x * 1.01, 0.3, z * 1.01], [x / R * 0.3, 1, 0.5], 0.13, { petals: 5, petal: [0xffd8ec, 0xffffff], fine: false }); } }
      const reeds = null, clumps = R < 2.2 ? [2.55] : [2.5, -2.0]; clumps.forEach((a0, q) => { for (let i = 0; i < (q ? 3 : 5); i++) { const a = a0 + (i - 2) * 0.2 / R * 1.6, r = shore(R, a) - 0.16 - (i % 2) * 0.2, x = Math.sin(a) * r, z = Math.cos(a) * r, h = [1.0, 1.35, 1.15, 1.5, 0.95][i] * (q ? 0.85 : 1), lx = Math.sin(a) * 0.12, lz = Math.cos(a) * 0.12;
        m.add(dye(tube([[x, 0.05, z], [x + lx * 0.3, h * 0.6, z + lz * 0.3], [x + lx, h, z + lz]], 0.024, 0.024, { seg: 4, rings: 3, caps: false }), (px, py) => k.set(0x3c9e3c).lerp(C3(0x9cd84a), py / h)), t, { in: reeds, ao: false }); m.add(loft([[0, 0.03, 0.03], [0.05, 0.066, 0.066], [0.24, 0.066, 0.066], [0.3, 0.02, 0.02]], { seg: 7, rings: 4 }), t, { in: reeds, p: [x + lx * 0.93, h - 0.12, z + lz * 0.93], tone: 0xa85f34, ao: false }); tuft(m, t, x, z, h * 0.62, rnd, { n: 2, y: 0.05, w: 0.05, node: reeds }); } });
      // jetty: three planks along two bearers, on four plump posts
      const wood = mats.wood(0xffffff), LT = 0xe8ab68, DK = 0xb8733f, slat = (l, w, h, q) => shiftUV(rbox(w, l, h, 0.03, { seg: 1 }), q * 0.37, q * 0.71).translate(0, -l / 2, 0), len = J.z0 - J.z1, cz = (J.z0 + J.z1) / 2, np = Math.max(3, Math.round(len / 0.34));
      for (const s of [-1, 1]) m.add(slat(len - 0.1, 0.14, 0.14, s + 4).rotateX(Math.PI / 2), wood, { tone: DK, p: [s * (J.w / 2 - 0.2), J.y - 0.15, cz] });
      for (let i = 0; i < np; i++) m.add(slat(J.w + (i % 2 ? 0.06 : -0.02), len / np - 0.03, 0.09, i + 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), wood, { p: [(rnd() - 0.5) * 0.03, J.y - 0.045, J.z1 + (i + 0.5) * len / np], r: [0, (rnd() - 0.5) * 0.035, 0], tone: [LT, 0xd99a58, 0xf6be7c][i % 3] });
      for (const s of [-1, 1]) for (const [z, h] of [[J.z1 + 0.12, 0.74], [J.z0 - 0.14, 0.56]]) { m.add(loft([[0, 0.11, 0.11], [h * 0.5, 0.1, 0.1], [h - 0.04, 0.115, 0.115], [h, 0.08, 0.08]], { seg: 8, rings: 4 }), wood, { tone: DK, p: [s * (J.w / 2 + 0.03), 0, z] }); if (h > 0.6) for (const y of [0.56]) m.add(tube(Array.from({ length: 8 }, (_, i) => [Math.sin(i / 8 * TAU) * 0.115, y, Math.cos(i / 8 * TAU) * 0.115]), 0.03, 0.05, { closed: true, seg: 5, rings: 10 }), wood, { p: [s * (J.w / 2 + 0.03), 0, z], tone: 0xfff0c4, ao: false }); }
      // lily pads in two rafts, one flower each, and the frog
      const raft = (name, a, q, big) => { const N = m.node(name, [Math.sin(a) * q, TOP + 0.03, Math.cos(a) * q]); lilyPad(m, t, N, 0, 0, big, a + 2.4, rnd); return N; };
      const f = shore(R, 0) / 2.8, A = raft('pads0', 2.0, R * 0.55, 0.46), B = raft('pads1', -1.15, R * 0.62, 0.38); lilyPad(m, t, A, 0.44 * Math.min(1, f + 0.1), 0.5 * Math.min(1, f + 0.1), 0.32, 1, rnd); if (R > 2.2) lilyPad(m, t, B, 0.16, -0.62, 0.3, 4, rnd);
      frog(m, g, A, [-0.04, 0.02, 0.02], -1.0); for (const [N, x, z, r] of [[B, 0.02, -0.02, 0.24]]) { bloom(m, t, N, [x, 0.07, z], [0.05, 1, 0.12], r, { petals: 7, petal: [0xe0408f, 0xff9ccc], open: 0.75, fine: false }); bloom(m, t, N, [x, 0.12, z], [0.05, 1, 0.12], r * 0.72, { petals: 5, petal: [0xff8fc0, 0xffe0ee], fine: false, open: 0.55, spin: 0.4 }); }
      const fm = M(0x08307c, { kind: 'glow', opacity: 0.62, side: THREE.DoubleSide }); [1.3, 1.05, 0.85].forEach((L, i) => shadowFish(m, 'fish' + i, L * clamp(R / 3, 0.65, 1.3), fm));
      const n2 = m.node('float', [J.w * 0.2, TOP, J.z1 - 0.75 * Math.min(1, R / 3)]); float(m, g, n2, 1.15);
      for (let i = 0; i < rings; i++) ripple(m, 'ripple' + i, rm);
    }
    const G = m.done({ ao: opts.marker ? 0 : 0.45, reach: 0.28 });
    for (let i = 0; i < rings; i++) G.getObjectByName('ripple' + i).traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.renderOrder = 3; o.castShadow = false; } }); // each ring fades on its own
    for (let i = 0; i < 3; i++) G.getObjectByName('fish' + i)?.traverse((o) => { if (o.isMesh) { o.renderOrder = 2.5; o.castShadow = false; } }); // drawn just after the water, so the shadows stay clear
    if (!opts.marker) { const w = poolWater({ outline: outline(radius(opts)), h: TOP, swell: 0.012 }); // coloured as if it were a metre deep
      const a = w.children[0].geometry.attributes.aA; for (let i = 0; i < a.count; i++) if (a.getY(i) !== 1) { a.setW(i, 0.9); if (a.getY(i) === 2) a.setZ(i, 0.9); } G.add(w); }
    return G;
  },
  animate(group, t, opts = {}) {
    tickWater(t); const R = radius(opts), J = jet(R), get = (n) => group.getObjectByName(n), fl = get('float'), base = opts.marker ? 0.09 : TOP;
    // every few seconds something nibbles: the float dips twice
    const q = wrap(t, 6), nib = Math.exp(-(((q - 4.2) / 0.16) ** 2)) + 1.3 * Math.exp(-(((q - 4.75) / 0.2) ** 2)); if (fl) { fl.position.y = base + 0.018 * Math.sin(t * 2.1) - nib * 0.07 * (opts.marker ? 2 : 1); fl.rotation.set(0.12 * Math.sin(t * 1.3) , 0, 0.14 * Math.sin(t * 1.7 + 1)); }
    for (let i = 0; i < 2; i++) { const o = get('ripple' + i); if (!o) continue; const k = wrap(t / 3 + i / 2, 1), s = mix(0.16, opts.marker ? 1.15 : 0.72, 1 - (1 - k) ** 1.7); o.position.set(fl.position.x, base + (opts.marker ? -0.06 : 0.022) + i * 0.003, fl.position.z); o.scale.set(s, 1, s); o.traverse((e) => { if (e.isMesh) e.material.opacity = 0.8 * (1 - k) ** 1.2 * sstep(0, 0.08, k); }); }
    if (opts.marker) return;
    // each fish has its own loop in the open water behind the jetty: middle, half sizes (share of R), start, seconds round
    [[0, -0.12, 0.6, 0.38, 5.2, 24], [0.1, -0.3, 0.3, 0.24, 2.4, -19], [-0.12, -0.1, 0.44, 0.52, 0.9, 29]].forEach(([cx, cz, a, b, ph, T], i) => { const o = get('fish' + i); if (!o) return;
      const at = (s) => { const w = ph + s / T * TAU; return [R * (cx + Math.sin(w) * a), R * (cz + Math.cos(w) * b * (i === 2 && Math.cos(w) > 0 ? 0.7 : 1))]; }, s = t + 0.7 * Math.sin(t * 0.9 + i * 2), p = at(s), n = at(s + 0.05), w = t * (4 + i) + i;
      o.position.set(p[0], 0.13 + i * 0.012, p[1]); o.rotation.y = Math.atan2(n[0] - p[0], n[1] - p[1]) + 0.07 * Math.sin(w + 1.2); swim(o, w); });
    ['pads0', 'pads1'].forEach((n, i) => { const o = get(n); if (o) { o.position.y = TOP + 0.032 + 0.008 * Math.sin(t * 1.3 + i * 2); o.rotation.set(0.02 * Math.sin(t * 1.1 + i), 0.07 * Math.sin(t * 0.5 + i * 2), 0.02 * Math.sin(t * 1.4 + i)); } });
    const f = get('frog'); if (f) { const p = 1 + 0.035 * Math.sin(t * 3); f.scale.set(p, 2 - p, p); }
  },
  variants: [{ label: 'Pond 6 m', opts: {} }, { label: 'Small pond 3.5 m', opts: { size: [3.5, 0.4, 3.5] } }, { label: 'Big pond 11 m', opts: { size: [11, 0.4, 11] } }, { label: 'Marker for your own water', opts: { marker: true } }],
  hitbox: (opts = {}) => { if (opts.marker) return [{ type: 'cylinder', size: [radius(opts), 0.4], sensor: true, note: 'fishing area' }];
    const R = radius(opts), J = jet(R), N = Math.round(clamp(R * 5, 10, 24)), half = Math.asin(clamp((J.w / 2 + 0.05) / shore(R, 0), 0, 1)), arc = TAU - 2 * half; return [...Array.from({ length: N }, (_, i) => { const a = half + (i + 0.5) / N * arc, r = shore(R, a) + 0.19; return { type: 'box', size: [arc / N * r * 1.06, 0.36, 0.52], pos: [Math.sin(a) * r, 0, Math.cos(a) * r], rot: [0, a, 0], note: 'rim stones: low, hop up' }; }),
      { type: 'box', size: [J.w, J.y, J.z0 - J.z1], pos: [0, 0, (J.z0 + J.z1) / 2], note: 'jetty: stand here to fish' }, ...zoneBoxes(outline(R), TOP, 0, 6, 'water: sensor, wade and fish')]; },
  notes: 'A natural pond in a grassy bank, ringed with sunny river stones, with reeds, lily pads and a small plank jetty that says: fish from here. Three fish shadows with wriggling tails circle below, rings spread on the water, the red and white float dips when something nibbles and a round frog sits on the big lily pad. The stones and jetty are low and solid; the water is only a touch zone. Small and big ponds grow more stones, and there is a float marker for water you built yourself.',
};
