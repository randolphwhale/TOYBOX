// Shared garden bits for the home outdoors: river stones, flowers, clover, grass, petals. All in vertex colours on two or three painted materials.
import { THREE, V3, M, TAU, mix, clamp, sstep, rng, loft, ball, tube, blade, smooth } from '../worldkit.js';

export const toy = () => M(0xffffff, { rim: 0.24 });                    // plants, paint, small things
export const shiny = () => M(0xffffff, { kind: 'gloss', reflect: 0.05 }); // bugs, frog, float
export const stoneMat = () => M(0xffffff, { tex: 'stone', emissive: 0x8078a8, glow: 0.24 });
const col = (h) => new THREE.Color(h);
// paint(x, y, z, nx, ny, nz) -> THREE.Color or hex, baked in the vertices
export function dye(g, fn) { g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, N = g.attributes.normal, c = new Float32Array(P.count * 3), k = new THREE.Color(); for (let i = 0; i < P.count; i++) { k.set(fn(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i))); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }

// A river stone: a plump, slightly lopsided loaf standing on y = 0, sunny on top and lavender at the foot. w along x.
export const STONES = [[0xfff2d8, 0xb9aee0], [0xf1e6da, 0xa9a4dc], [0xffe6c4, 0xc2a8cc], [0xe2e2f0, 0x9a9cd6]];
export function riverStone(w, h, d, R, { seg = 10, rings = 5, pal = Math.floor(R() * 4) } = {}) {
  const a = R() * TAU, b = R() * TAU, lx = (R() - 0.5) * 0.12 * w, lz = (R() - 0.5) * 0.12 * d, X = w / 2, Z = d / 2, [t, s] = STONES[pal].map(col), k = new THREE.Color();
  const g = loft([[0, X * 0.9, Z * 0.9, 0, 2.7], [h * 0.3, X, Z, 0, 2.7, 0], [h * 0.68, X * 0.88, Z * 0.88, lz * 0.5, 2.6, lx * 0.5], [h * 0.93, X * 0.56, Z * 0.56, lz, 2.3, lx], [h, X * 0.04, Z * 0.04, lz, 2, lx]], { seg, rings, capA: false, capB: false, f: (u) => 1 + 0.035 * Math.sin(u * TAU * 2 + a) + 0.03 * Math.sin(u * TAU * 3 + b) });
  return dye(g, (x, y, z, nx, ny) => k.copy(s).lerp(t, sstep(-0.1, 0.75, ny * 0.7 + y / h * 0.35)));
}
// Grass tuft of fat blades
export function tuft(m, mat, x, z, h, R, { n = 5, y = 0, dark = 0x3faf3a, light = 0xa4e24a, spread = 0.05, w = 0.04, node } = {}) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.8, l = h * (0.7 + R() * 0.45), k = new THREE.Color(), A = col(dark), B = col(light);
    m.add(dye(blade(l, w, l * (0.3 + R() * 0.25), 3), (px, py) => k.copy(A).lerp(B, clamp(py / l) * 0.9)), mat, { in: node, p: [x + Math.sin(a) * spread, y, z + Math.cos(a) * spread], r: [0, a, 0], ao: false }); }
}
// Euler that turns +Y to N
export const aim = (N, spin = 0) => { const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), (N.isVector3 ? N.clone() : V3(...N)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), spin)), e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return [e.x, e.y, e.z]; };
// One big toy flower head, facing N, radius r. open 1 = flat and wide, 0 = a closed cup. petal: [root colour, tip colour]
export function bloom(m, mat, node, p, N, r, { petals = 6, petal = [0xe0409a, 0xff9cc8], heart = 0xffd23a, open = 1, spin = 0, fine = true, broad = 1 } = {}) {
  const e = new THREE.Euler(...aim(N, spin), 'YXZ'), q0 = new THREE.Quaternion().setFromEuler(e), P = V3(...p), [A, B] = petal.map(col), k = new THREE.Color();
  const L = r * 0.72, W = Math.min(r * 0.46, Math.PI * r * 0.62 / petals * 1.12) * broad, lift = mix(1.66, 0.2, open), base = r * mix(0.24, 0.2, open);
  const one = dye(ball(1, fine ? 7 : 5, fine ? 4 : 3, W, r * 0.13, L / 2), (x, y, z) => k.copy(A).lerp(B, sstep(-L * 0.4, L * 0.35, z)));
  for (let i = 0; i < petals; i++) { const a = i / petals * TAU, q = q0.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), a)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -lift)), c = V3(0, r * 0.05, base).applyAxisAngle(V3(0, 1, 0), a).applyQuaternion(q0).add(V3(0, 0, L / 2).applyQuaternion(q)).add(P), E = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    m.add(one, mat, { in: node, p: c.toArray(), r: [E.x, E.y, E.z], ao: false }); }
  if (open > 0.4) m.add(ball(1, fine ? 9 : 6, fine ? 5 : 3, r * 0.33, r * 0.22, r * 0.33), mat, { in: node, p: V3(0, r * 0.12, 0).applyQuaternion(q0).add(P).toArray(), r: aim(N), tone: heart, ao: false, shade: (x, y) => 1 + y * 0.8 });
  else { m.add(ball(1, 8, 5, r * 0.3, r * 0.26, r * 0.3), mat, { in: node, p: P.toArray(), r: aim(N), tone: 0x55bb3c, ao: false }); m.add(loft([[0, r * 0.24, r * 0.24], [L * 0.75, r * 0.26, r * 0.26], [L * 1.02, r * 0.13, r * 0.13], [L * 1.14, 0.002, 0.002]], { seg: 8, rings: 5, capA: false, capB: false }), mat, { in: node, p: P.toArray(), r: aim(N), tone: petal[1], ao: false }); }
}
// Fat pointed leaf lying along +Z from its root, curling up then over. 
export function fatLeaf(len, wide, curl = 0.3, { a = 0x2f9d3e, b = 0x9be04a, seg = 6 } = {}) {
  const A = col(a), B = col(b), k = new THREE.Color();
  return dye(tube([[0, 0, 0], [0, len * curl * 0.75, len * 0.38], [0, len * curl, len * 0.72], [0, len * curl * 0.72, len]], (v) => wide / 2 * Math.pow(Math.sin(Math.PI * clamp(v * 0.86 + 0.1)), 0.8), (v) => 0.018 * (1 - v * 0.6), { seg, rings: 5 }), (x, y, z) => k.copy(A).lerp(B, clamp(z / len * 0.75 + Math.abs(x) / wide * 0.4)));
}
// Clover: heart-shaped leaflets round a stalk. n = 3, or 4 for the lucky one
export function clover(m, mat, node, x, z, h, r, n, R, { a = 0x2fa04a, b = 0x7be05a, lean = [0, 0.25] } = {}) {
  const N = V3(lean[0], 1, lean[1]).normalize(), top = V3(x + lean[0] * h * 0.4, h, z + lean[1] * h * 0.4), q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(...aim(N, R() * TAU), 'YXZ'));
  m.add(tube([[x, 0, z], [mix(x, top.x, 0.4), h * 0.6, mix(z, top.z, 0.4)], top], 0.017, 0.017, { seg: 5, rings: 3, caps: false }), mat, { in: node, tone: a, ao: false });
  const A = col(a), B = col(b), W = col(0xd8ffb0), k = new THREE.Color(), g = leaflet(r, n), gg = dye(g, (px, py, pz) => { const d = Math.hypot(px, pz) / r; return k.copy(A).lerp(B, sstep(0.1, 0.6, d)).lerp(W, 0.75 * sstep(0.16, 0.06, Math.abs(d - 0.55 - Math.abs(px) / r * 0.2))); });
  for (let i = 0; i < n; i++) { const q = q0.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), i / n * TAU)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -0.22)), E = new THREE.Euler().setFromQuaternion(q, 'YXZ'); m.add(gg, mat, { in: node, p: top.toArray(), r: [E.x, E.y, E.z], ao: false }); }
}
// a domed heart along +Z with its point at the origin
function leaflet(r, n) {
  const w = r * (n > 3 ? 0.42 : 0.5), L = [[0, 0], [0.62, 0.3], [1, 0.66], [0.86, 0.95], [0.42, 1.02], [0, 0.84]].map(([a, b]) => [a * w, b * r]), rim = [...L, ...L.slice(1, 5).reverse().map(([a, b]) => [-a, b])], pos = [], mid = [0, r * 0.12, r * 0.6], T = 0.02;
  rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length]; pos.push(...mid, p[0], 0, p[1], q[0], 0, q[1], p[0], 0, p[1], p[0] * 0.9, -T, p[1] * 0.95, q[0], 0, q[1], q[0], 0, q[1], p[0] * 0.9, -T, p[1] * 0.95, q[0] * 0.9, -T, q[1] * 0.95); });
  const g = new THREE.BufferGeometry(); for (let i = 0; i < pos.length; i += 9) { const s = pos.slice(i + 3, i + 6); for (let j = 0; j < 3; j++) { pos[i + 3 + j] = pos[i + 6 + j]; pos[i + 6 + j] = s[j]; } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); 
  const p = g.attributes.position, A = V3(), B = V3(), D = V3(); A.fromBufferAttribute(p, 0); B.fromBufferAttribute(p, 1).sub(A); D.fromBufferAttribute(p, 2).sub(A); if (B.cross(D).y < 0) for (let i = 0; i < pos.length; i += 9) for (let j = 0; j < 3; j++) { const s = p.array[i + 3 + j]; p.array[i + 3 + j] = p.array[i + 6 + j]; p.array[i + 6 + j] = s; }
  return smooth(g, -0.2);
}
export const wrap = (t, T) => ((t % T) + T) % T;
export { rng };
