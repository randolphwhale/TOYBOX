// Side view kit: the paper stage maker's bench, shared by vw_layer_door, vw_shutter and vw_backdrop.
//   cutCard(outline, opts)   a sheet of thick card: painted face, a WHITE CUT EDGE all round, kraft back. One geometry, colours baked in.
//                            backTone: paint the back too, with its own white border (for pieces seen from both sides)
//   gouache()                the one material for all card (brush strokes at a fixed size in metres), so a node of cards is one draw call
//   pin / pinLegs            brass split pin: slotted dome in front, two splayed legs behind
//   string, bead             twine and wooden beads
import { THREE, M, C, TAU, V3, clamp, mix, rng, lathe, ball, tube, rbox, roundPath, paint, mergeGeos, mats, shiftUV } from '../worldkit.js';

export const WHITE = 0xfffaf0, KRAFT = 0xf0cb92, BRASS = 0xffc648, WOOD = 0xf2b873;
const strokes = () => paint('sidekit-gouache', 256, 256, 2, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const R = rng(41); g.lineCap = 'round'; g.filter = 'blur(2px)';
  for (let i = 0; i < 40; i++) { const x = R() * w, y = R() * h, l = 40 + R() * 70, q = (R() - 0.5) * 1.1, b = (R() - 0.5) * 22; g.strokeStyle = i % 2 ? `rgba(110,90,170,${0.018 + R() * 0.02})` : 'rgba(255,255,255,0.8)'; g.lineWidth = 14 + R() * 20; // broad, faint, in all directions
    for (const a of [-w, 0, w]) for (const c of [-h, 0, h]) { g.beginPath(); g.moveTo(x + a, y + c); g.quadraticCurveTo(x + a + l / 2, y + c + b + l * q / 2, x + a + l, y + c + l * q); g.stroke(); } }
  g.filter = 'none';
});
export const gouache = () => M(0xffffff, { tex: strokes(), rim: 0.06 });
export const lit = (a = 1, b = 1.6) => (x, y, z, nx, ny, nz) => (nz < -0.5 ? b : a); // backs are always in shade: paint them brighter
export const wood = (c = WOOD) => mats.wood(c);

// ------------------------------------------------------------------ card
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a; };
export function inset(p, d) { // move every corner inwards (outline counter-clockwise, holes clockwise); keeps the count, so rings can be joined
  const n = p.length, N = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  return p.map((a, i) => { const u = N[(i + n - 1) % n], v = N[i], k = d / Math.max(0.3, 1 + u[0] * v[0] + u[1] * v[1]); return [a[0] + (u[0] + v[0]) * k, a[1] + (u[1] + v[1]) * k, a[2]]; });
}
// outline [[x, y, cornerRadius?]...]; T thickness; rim = width of the white border on the face; b = chamfer (0 = none); back: null leaves the back open. Centred on z = 0, front +Z.
export function cutCard(outline, { T = 0.06, rim = 0.05, b = Math.min(0.018, T * 0.35), tone = 0xffffff, edge = WHITE, back = KRAFT, round = 0.05, steps = 2, holes = [], bottomRim = true, backTone = null } = {}) {
  const pos = [], nor = [], col = [], lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, E = lin(edge), F = lin(tone), B = lin(back);
  const tri = (a, na, c, nc, d, nd, k) => { pos.push(...a, ...c, ...d); nor.push(...na, ...nc, ...nd); col.push(...k, ...k, ...k); };
  const quad = (a, na, c, nc, d, nd, e, ne, k) => { tri(a, na, c, nc, d, nd, k); tri(a, na, d, nd, e, ne, k); };
  const faces = [], backs = [], K = backTone == null ? null : lin(backTone), Z = [0, 0, 1], Y = [0, 0, -1], z = T / 2;
  [outline, ...holes].forEach((o, h) => {
    let raw = o.map((p) => [p[0], p[1], p[2] ?? round]); if ((area(raw) < 0) === (h === 0)) raw = raw.slice().reverse();
    const at = (d) => roundPath(d ? inset(raw, d) : raw, round, steps), R0 = at(0), R1 = at(b), R2 = at(b + rim), n = Math.min(R0.length, R1.length, R2.length);
    if (!bottomRim) { const y0 = Math.min(...raw.map((p) => p[1])); for (let i = 0; i < n; i++) if (R0[i][1] < y0 + 1e-3) R2[i][1] = R1[i][1] = y0; }
    const N = R0.map((p, i) => { const a = R0[(i + n - 1) % n], c = R0[(i + 1) % n], f = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[1] - u[1]) / l, -(v[0] - u[0]) / l]; }; const u = f(a, p), v = f(p, c), s = u[0] * v[0] + u[1] * v[1]; if (s < 0.4) return [u, v]; const l = Math.hypot(u[0] + v[0], u[1] + v[1]); const m = [(u[0] + v[0]) / l, (u[1] + v[1]) / l]; return [m, m]; });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = R0[i], q = R0[j], p1 = R1[i], q1 = R1[j], p2 = R2[i], q2 = R2[j], a = N[i][1], c = N[j][0], k = 0.7071;
      quad([...p, -z], [...a, 0], [...q, -z], [...c, 0], [...q, z - b], [...c, 0], [...p, z - b], [...a, 0], E);
      if (b > 0) { const ca = [a[0] * k, a[1] * k, k], cc = [c[0] * k, c[1] * k, k]; quad([...p, z - b], ca, [...q, z - b], cc, [...q1, z], cc, [...p1, z], ca, E); }
      if (rim > 0) quad([...p1, z], Z, [...q1, z], Z, [...q2, z], Z, [...p2, z], Z, E); if (K) quad([...q, -z], Y, [...p, -z], Y, [...p2, -z], Y, [...q2, -z], Y, E); }
    faces.push(R2); backs.push(K ? R2 : R0);
  });
  const fill = (L, zz, nn, k, flip) => { const v = L.map((l) => l.map((p) => new THREE.Vector2(p[0], p[1]))), all = L.flat(); for (const [a, c, d] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) { const q = flip ? [a, d, c] : [a, c, d]; tri([...all[q[0]], zz], nn, [...all[q[1]], zz], nn, [...all[q[2]], zz], nn, k); } };
  fill(faces, z, Z, F, false); if (back != null) fill(backs, -z, Y, K || B, true);
  const g = new THREE.BufferGeometry(), uv = new Float32Array(pos.length / 3 * 2); for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3] + pos[i * 3 + 2]; uv[i * 2 + 1] = pos[i * 3 + 1]; }
  for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g;
}
// thin coloured paper glued on a card (no white border): cheap, front only
export const paper = (outline, tone, o = {}) => cutCard(outline, { T: 0.03, rim: 0, b: 0.008, tone, edge: tone, back: tone, ...o });

// ------------------------------------------------------------------ fittings
export function pin(m, node, mat, x, y, z, r = 0.07, a = 0.6) { // slotted dome facing +Z
  m.add(lathe([[r, 0], [r, r * 0.22], [r * 0.62, r * 0.62], [0, r * 0.7]], { seg: 8, fillet: 0, cos: -1 }).rotateX(Math.PI / 2), mat, { in: node, p: [x, y, z], ao: false });
  m.add(new THREE.PlaneGeometry(r * 1.15, r * 0.24), gouache(), { in: node, p: [x, y, z + r * 0.72], r: [0, 0, a], tone: 0x9a5a1c, ao: false, shadow: false });
}
export function pinLegs(m, node, mat, x, y, z, s = 0.2, a = 0.5) { // the two legs bent flat behind the card (facing -Z)
  const g = new THREE.BoxGeometry(s, 0.05, 0.02).translate(s / 2, 0, 0); for (const k of [0, 1]) m.add(g, mat, { in: node, p: [x, y, z - 0.012 - k * 0.004], r: [0, 0, a + k * 2.7], ao: false });
}
export const string = (m, node, a, b, r = 0.016, tone = 0xfff0d0) => m.add(tube([a, b], r, r, { seg: 5, rings: 1, caps: false }), gouache(), { in: node, tone, ao: false, shadow: false });
export const arcPts = (cx, cy, rx, ry, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, 0]; });
// wavy edge going up (or down) at x: lobes of cut paper. Returns points from y0 to y1; amp > 0 bulges to +x
export const lobes = (x, y0, y1, n, amp, seed = 1, k = 4) => { const R = rng(seed), o = [], w = Array.from({ length: n }, () => 0.75 + R() * 0.5), s = w.reduce((a, c) => a + c, 0); let y = y0; w.forEach((q) => { const h = q / s * (y1 - y0), a = amp * (0.75 + R() * 0.5); for (let i = 0; i < k; i++) { const t = i / k; o.push([x + Math.pow(Math.sin(t * Math.PI), 0.6) * a, y + t * h, 0]); } y += h; }); return o; };
export const board = (w, h, d, r = 0.035, seed = 1) => shiftUV(rbox(h, w, d, r, { seg: 1 }), seed * 1.37, seed * 2.11).translate(0, -w / 2, 0).rotateZ(Math.PI / 2).translate(0, h / 2, 0); // lies along x, stands on y = 0, grain along its length
export { THREE, C, TAU, V3, clamp, mix, rng, mergeGeos, lathe, ball, tube, rbox };
