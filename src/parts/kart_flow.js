// Grind rail, wall and glide panel for karts (w, 26 December 2026). How a kart uses them: kits/kart/drive/flow.js.
// kit_kart_track.js adds them to its props. One look for the three: teal for what you ride, cream for what holds it, navy underneath.
import * as THREE from 'three';
import { box, poly, surface } from '../collision/shapes.js';

const TEAL = 0x18b7b0, CREAM = 0xfff3dc, NAVY = 0x2f3e66, SKY = 0x3f9cf0, SUN = 0xffc928, R = 0.13;
const val = (part, k, d) => (part.props?.[k] ?? d), num = (label, d, soft, hard, step, tip) => ({ type: 'number', label, default: d, min: hard[0], max: hard[1], soft, hard, step, tip });
const smooth = (q) => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); };

// the rail as points in the piece's own space, one a metre: ahead is +Z, a bend to the left turns towards +X as on track pieces
export function railPoints(part) {
  const L = Math.max(6, val(part, 'length', 30)), H = val(part, 'height', 1), rise = val(part, 'rise', 0), turn = (val(part, 'bend', 0) * Math.PI) / 180, low = val(part, 'ends', 'ground') === 'ground', n = Math.ceil(L), out = []; let x = 0, z = 0;
  for (let i = 0; i <= n; i++) {
    const s = (i / n) * L, dip = low ? Math.min(smooth(s / 5), 1) : 1, off = low ? 1 - smooth((s - (L - 5)) / 5) * (rise > 0.5 ? 0 : 1) : 1;
    out.push([x, 0.12 + (H - 0.12) * dip * off + rise * smooth(s / L), z]); const a = turn * ((i + 0.5) / n); x += Math.sin(a) * (L / n); z += Math.cos(a) * (L / n);
  }
  return out;
}
const V = (p) => new THREE.Vector3(...p);
function railMesh(part, kit) {
  const g = kit.group(), P = railPoints(part).map(V), curve = new THREE.CatmullRomCurve3(P), len = curve.getLength();
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(160, P.length * 2), R, 9), kit.mat(TEAL)); tube.castShadow = true; g.add(tube);
  for (const p of [P[0], P[P.length - 1]]) { const b = kit.sphere(R * 1.75, CREAM); b.position.copy(p); g.add(b); }
  const n = Math.max(2, Math.round(len / 5)), up = new THREE.Vector3(0, 1, 0);
  for (let i = 1; i < n; i++) {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n); const band = kit.cyl(R * 1.28, R * 1.28, 0.42, CREAM, 10); band.quaternion.setFromUnitVectors(up, t); band.position.copy(p).addScaledVector(t, -0.21); g.add(band);
    if (p.y < 0.45 || p.y > 7) continue; const post = kit.cyl(0.075, 0.095, p.y - R * 0.6, NAVY, 8); post.position.set(p.x, 0, p.z); g.add(post); const foot = kit.cyl(0.24, 0.3, 0.1, NAVY, 10); foot.position.set(p.x, 0, p.z); g.add(foot);
  }
  return g;
}
function railSolids(part) {
  const P = railPoints(part), out = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = ((b[2] - a[2]) / l) * R, sz = (-(b[0] - a[0]) / l) * R, top = Math.max(a[1], b[1]) + R * 0.6, cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2;
    out.push(poly([[a[0] - sx - cx, a[2] - sz - cz], [b[0] - sx - cx, b[2] - sz - cz], [b[0] + sx - cx, b[2] + sz - cz], [a[0] + sx - cx, a[2] + sz - cz]], R * 1.8, [cx, Math.max(0, top - R * 1.8), cz]));
  }
  return out;
}
const chevron = (w, d, thick) => { const s = new THREE.Shape(), a = w / 2, k = thick; s.moveTo(-a, 0); s.lineTo(0, d); s.lineTo(a, 0); s.lineTo(a, k); s.lineTo(0, d + k); s.lineTo(-a, k); s.closePath(); return new THREE.ShapeGeometry(s); };

function wallMesh(part, kit) {
  const L = val(part, 'length', 24), H = val(part, 'height', 6), g = kit.group(), body = kit.roundedBox(0.5, H, L, 0.14, CREAM); g.add(body);
  for (const y of [0.0, H - 0.34]) { const rail = kit.roundedBox(0.66, 0.34, L + 0.1, 0.12, NAVY); rail.position.y = y; g.add(rail); }
  const n = Math.max(1, Math.round(L / 4)), m = new THREE.MeshStandardMaterial({ color: TEAL, roughness: 0.6, side: THREE.DoubleSide }), sh = chevron(H * 0.42, 0.95, 0.75);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const c = new THREE.Mesh(sh, m); c.rotation.set(0, 0, 0); c.matrixAutoUpdate = true; const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)); c.quaternion.setFromRotationMatrix(M); c.position.set(s * 0.262, H / 2, -L / 2 + ((i + 0.5) * L) / n - 0.85); g.add(c); }
  return g;
}
const boardTop = (q) => Math.max(0, q) ** 1.8, PANEL = { width: 10, length: 8, rise: 1.2, lift: 9, pull: 1 };
const pv = (part, k) => val(part, k, PANEL[k]);
function panelMesh(part, kit) {
  const W = pv(part, 'width'), D = pv(part, 'length'), H = pv(part, 'rise'), g = kit.group(), n = 12, y = (z, up = 0) => H * boardTop(z / D + 0.5) + 0.05 + up, pos = [], idx = [];
  const strip = (x0, x1, up, mat, inset = 0) => { pos.length = idx.length = 0; for (let i = 0; i <= n; i++) { const z = -D / 2 + inset + ((D - 2 * inset) * i) / n; pos.push(x0, y(z, up), z, x1, y(z, up), z); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setIndex([...idx]); b.computeVertexNormals(); const m = new THREE.Mesh(b, mat); m.receiveShadow = true; g.add(m); };
  const two = (c, glow = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, side: THREE.DoubleSide, emissive: c, emissiveIntensity: glow });
  strip(-W / 2, W / 2, 0, two(SKY, 0.25));
  const white = two(CREAM, 0.5); for (let k = 0; k < 3; k++) { // three wide wings pointing the way
    const c = new THREE.BufferGeometry(), at = -D / 2 + D * (0.16 + k * 0.27), a = W * 0.36, d = 0.9, t = 0.62, pts = []; const quad = (x0, z0, x1, z1) => { const e = (x, z) => [x, y(Math.min(D / 2, z), 0.03), Math.min(D / 2, z)]; const p = [e(x0, z0), e(x1, z1), e(x1, z1 + t), e(x0, z0 + t)]; for (const i of [0, 1, 2, 0, 2, 3]) pts.push(...p[i]); };
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) quad(s * a * (1 - i / 4), at + (d * i) / 4, s * a * (1 - (i + 1) / 4), at + (d * (i + 1)) / 4); c.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); c.computeVertexNormals(); g.add(new THREE.Mesh(c, white)); }
  for (const s of [-1, 1]) { // side cheeks close the ramp, a fin stands at each corner of the lip
    const p = []; for (let i = 0; i < n; i++) { const z0 = -D / 2 + (D * i) / n, z1 = z0 + D / n, x = (s * W) / 2; p.push(x, 0, z0, x, 0, z1, x, y(z1), z1, x, 0, z0, x, y(z1), z1, x, y(z0), z0); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.computeVertexNormals(); g.add(new THREE.Mesh(b, two(NAVY)));
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(1.7, 0); sh.quadraticCurveTo(1.5, 1.2, 2.1, 1.9); sh.quadraticCurveTo(0.7, 1.6, 0, 0); const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), two(SUN)); fin.rotation.y = -Math.PI / 2; fin.position.set((s * W) / 2 + 0.09 + (s > 0 ? 0.12 : -0.12), H * 0.62, D / 2 - 1.9); fin.castShadow = true; g.add(fin); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H + 0.05), two(NAVY)); back.position.set(0, (H + 0.05) / 2, D / 2); g.add(back); return g;
}
export function flowProps(prop) {
  prop('kt_grind_rail', 'jumps', 'Grind Rail', 'A kart drives or lands on it and grinds along, sparks building; a side jump or the end pays the boost', { size: [0.6, 1.2, 30],
    sizeFor: (part) => { const P = railPoints(part), m = (i) => Math.max(...P.map((p) => Math.abs(p[i]))); return [2 * m(0) + 0.6, m(1) + 0.3, 2 * m(2) + 0.4]; },
    props: { length: num('Length', 30, [10, 80], [6, 200], 1, 'Length (m)'), bend: num('Bend', 0, [-120, 120], [-360, 360], 5, 'How far it turns, in degrees: + to the left'), rise: num('Climb', 0, [-10, 10], [-40, 40], 0.5, 'How much higher it ends (m)'), height: num('Height', 1, [0.6, 3], [0.4, 12], 0.1, 'How high it stands (m)'), ends: { type: 'select', label: 'Ends', options: ['ground', 'high'], default: 'ground', tip: 'Ground: the start comes down so a kart can drive on. High: only for karts that land on it' } },
    mesh: railMesh, colliders: railSolids, extra: { kartRail: railPoints } });
  prop('kt_wall_run', 'jumps', 'Bounce Wall', 'A kart in the air runs along it for a moment, then leaps off with a trick for a boost. Any smooth wall works; this one shows it', { size: [0.7, 6, 24],
    sizeFor: (part) => [0.7, val(part, 'height', 6), val(part, 'length', 24)], props: { length: num('Length', 24, [8, 60], [5, 200], 1, 'Length (m)'), height: num('Height', 6, [4, 12], [3, 40], 0.5, 'Height (m)') },
    mesh: wallMesh, colliders: (part) => [box(0.52, val(part, 'height', 6), val(part, 'length', 24))] });
  prop('kt_glide_panel', 'jumps', 'Glide Panel', 'Throws a kart into the air the way it points and opens its wings: lean to the sides, float or dive, and land on the road ahead', { size: [10, 1.5, 8],
    sizeFor: (part) => [pv(part, 'width'), pv(part, 'rise') + 0.2, pv(part, 'length')], props: { width: num('Width', 10, [5, 16], [3, 40], 0.5, 'Width (m)'), length: num('Length', 8, [5, 14], [4, 30], 0.5, 'Length (m)'), rise: num('Ramp height', 1.2, [0.2, 3], [0, 8], 0.1, 'Height of the far edge (m)'), lift: num('Lift', 9, [2, 18], [0, 40], 0.5, 'How hard it throws the kart up: more lift, a longer flight'), pull: num('Drawn to the road', 1, [0, 1], [0, 2], 0.1, 'How strongly the road ahead draws the kart in while nobody steers: 0 for open country') },
    mesh: panelMesh, colliders: (part) => [surface(pv(part, 'width'), pv(part, 'rise') + 0.05, pv(part, 'length'), (u, v) => boardTop((v + 1) / 2), [0, 0, 0], { kartBoard: true })],
    kartZone: (part) => ({ kind: 'glide', pos: [0, 0, 0], size: [pv(part, 'width'), pv(part, 'rise') + 2, pv(part, 'length')], rise: pv(part, 'rise'), lift: pv(part, 'lift'), pull: pv(part, 'pull') }) });
}

// ------------------------------------------------------------------ the blue walls of a half-pipe: deeper blue at the foot, violet at
// the lip, cream arrows that show the way up, and a round cream coping. at(i, u): a point of the road's surface; xs(i): its cross-section
export const PIPE_CUTS = 8; // strips up a wall, the same for the road's own mesh and the blue over it
export function airWalls(s, at, xs) {
  const g = new THREE.Group(), lo = new THREE.Color(0x2f8ff0), hi = new THREE.Color(0x8a5cf0), c = new THREE.Color(), pos = [], col = [], idx = [], ap = [], ai = [], R = PIPE_CUTS, v = new THREE.Vector3();
  const up = (i, u, lift) => { const a = at(i, u), b = at(i, u + 0.02), n = v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(...s.T[i])).normalize(); if (n.dot(new THREE.Vector3(...s.U[i])) < -0.01) n.negate(); return [a[0] + n.x * lift, a[1] + n.y * lift, a[2] + n.z * lift]; };
  for (const side of [1, -1]) {
    if (xs(0).side && xs(0).side !== side) continue; const base = pos.length / 3, rim = [];
    for (let i = 0; i < s.n; i++) {
      const x = xs(i), risen = Math.min(1, x.phi / (Math.PI / 2)); for (let j = 0; j <= R; j++) { const q = j / R; pos.push(...up(i, side * (x.f + (x.umax - x.f) * q), 0.025)); c.copy(lo).lerp(hi, q); col.push(c.r, c.g, c.b); if (i && j) { const k = base + i * (R + 1) + j; idx.push(...(side > 0 ? [k - R - 2, k - R - 1, k - 1, k - 1, k - R - 1, k] : [k - R - 2, k - 1, k - R - 1, k - 1, k, k - R - 1])); } }
      if (risen > 0.03) rim.push(new THREE.Vector3(...at(i, side * x.umax)));
    }
    if (rim.length > 3) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim.filter((_, i) => i % 3 === 0 || i === rim.length - 1)), Math.min(120, rim.length), 0.17, 8), LIP()); m.material.shadowSide = THREE.DoubleSide; m.castShadow = true; g.add(m); for (const e of [rim[0], rim[rim.length - 1]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), LIP()); b.position.copy(e); g.add(b); } }
    const n = Math.max(1, Math.round((s.len - 4) / 4)); for (let k = 0; k < n; k++) { // an arrow every four metres, where the wall is tall enough
      const mid = 2 + ((k + 0.5) * (s.len - 4)) / n, i0 = s.S.findIndex((z) => z >= mid), x = xs(i0); if (i0 < 0 || x.phi < 1.1) continue;
      for (const row of [0.2, 0.52]) { const W = 1.25, tall = 0.2, thick = 0.13, P = (a, q) => { const z = mid + a * W; let i = s.S.findIndex((w) => w >= z); if (i < 1) i = 1; const t = (z - s.S[i - 1]) / (s.S[i] - s.S[i - 1] || 1), u = (j) => side * (xs(j).f + (xs(j).umax - xs(j).f) * q), A = up(i - 1, u(i - 1), 0.075), B = up(i, u(i), 0.075); return A.map((w, m) => w + (B[m] - w) * t); };
        const o = ap.length / 3, N = 6; for (let j = 0; j <= N; j++) { const a = (j / N) * 2 - 1, q = row + tall * (1 - Math.abs(a)); ap.push(...P(a, q), ...P(a, q + thick)); if (j) { const m = o + j * 2; ai.push(...(side > 0 ? [m - 2, m, m - 1, m - 1, m, m + 1] : [m - 2, m - 1, m, m - 1, m + 1, m])); } } }
    }
  }
  const mk = (p, i, mat, cl) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (cl) b.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); b.setIndex(i); b.computeVertexNormals(); const m = new THREE.Mesh(b, mat); m.receiveShadow = true; g.add(m); };
  if (idx.length) mk(pos, idx, AIR(), col); if (ai.length) mk(ap, ai, ARROW()); return g;
}
const once = (make) => { let m; return () => (m ||= make()); };
const LIP = once(() => new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.6 })), ARROW = once(() => new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.6, emissive: CREAM, emissiveIntensity: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }));
const AIR = once(() => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x2f6fe0, emissiveIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
