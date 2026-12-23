// Shared shapes of the World effects family (weather_machine, sky_controller): clouds, suns, moons, drops and flakes.
// Everything painted uses ONE white gloss material and gets its colour from the `tone` baked in the vertices, so a piece stays at few draw calls.
import { M, V3, TAU, THREE, extrude, tube, ball, lathe, metreUV, smooth, mats } from '../worldkit.js';

export const PAINT = () => mats.paint(0xffffff);
export const BRASS = () => M(0xffc04a, { kind: 'metal', glow: 0.1, emissive: 0xffa030 });
export const FLUFF = () => M(0xffffff, { glow: 0.14, emissive: 0xfff6ea });

// Paint a geometry face by face: fn(centre of the triangle) -> hex. Crisp edges between colours, no extra material.
export function dye(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = new Float32Array(p.count * 3), v = V3(), q = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) { v.set(0, 0, 0); for (let j = 0; j < 3; j++) { v.x += p.getX(i + j) / 3; v.y += p.getY(i + j) / 3; v.z += p.getZ(i + j) / 3; } q.set(fn(v)); for (let j = 0; j < 3; j++) c.set([q.r, q.g, q.b], (i + j) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
// One closed cloud skin round a few balls [x, y, z, r], flat-bottomed. About 1 m wide at s = 1.
const PUFFS = [[0, 0.06, 0, 0.3], [-0.3, -0.03, 0.03, 0.2], [0.3, -0.02, 0, 0.22], [0.12, 0.2, -0.02, 0.22], [-0.13, 0.14, 0.05, 0.22], [0.1, -0.02, 0.17, 0.2], [-0.1, -0.02, -0.17, 0.2]];
export function cloud(s = 1, detail = 4, balls = PUFFS) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, d = V3(), c = V3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize(); let far = 0.05;
    for (const [x, y, z, r] of balls) { c.set(x, y, z); const b = d.dot(c), h = b * b - c.lengthSq() + r * r; if (h > 0) far = Math.max(far, b + Math.sqrt(h)); }
    d.multiplyScalar(far); if (d.y < -0.13) d.y = -0.13 + (d.y + 0.13) * 0.25; p.setXYZ(i, d.x * s, d.y * s, d.z * s);
  }
  metreUV(g); return smooth(g, 0.1);
}
// Rain drop, tip up, centred.
export const drop = (r = 0.05, seg = 7) => lathe([[0, -r], [r * 0.95, -r * 0.8, r], [r * 0.75, r * 0.5, r * 0.5], [0, r * 2]], { seg, fillet: r * 0.6, steps: 1, cos: 0 });
// Snowflake: three chunky crossed bars with short side arms.
export function flakePts(R) { const o = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; for (const [r, w] of [[0.3, -0.52], [0.55, -0.24], [0.78, -0.42], [1, -0.2], [1, 0.2], [0.78, 0.42], [0.55, 0.24]]) o.push([Math.cos(a + w) * r * R, Math.sin(a + w) * r * R, 0]); } return o; }
export const flake = (R = 0.1, d = 0.05, bevel = 0) => extrude(flakePts(R), d, { bevel, bseg: 1 });
// Sun: a plump disc in a collar of chunky rounded rays.
export function sunRays(R = 0.2, n = 8, d = 0.1, inner = 0.66) { const o = []; for (let i = 0; i < n; i++) for (const [f, r] of [[-0.32, inner], [0, 1], [0.32, inner]]) { const a = Math.PI / 2 + (i + f) / n * TAU; o.push([Math.cos(a) * r * R, Math.sin(a) * r * R, r === 1 ? R * 0.1 : 0]); } return extrude(o, d, { bevel: d * 0.36, bseg: 1, steps: 1 }); }
// Crescent moon like a croissant: fat in the middle, round tips, open towards +X.
export function crescent(R = 0.18, w = 0.075, { depth = 1, open = 0.95, seg = 10, rings = 14 } = {}) {
  const pts = Array.from({ length: 11 }, (_, i) => { const a = open + i / 10 * (TAU - open * 2); return [Math.cos(a) * R, Math.sin(a) * R, 0]; });
  return tube(pts, (v) => w * (0.14 + 0.86 * Math.sin(v * Math.PI) ** 0.75), (v) => w * depth * (0.14 + 0.86 * Math.sin(v * Math.PI) ** 0.75), { seg, rings, up: V3(0, 0, 1) });
}
// Cheap drum with softened edges on y = 0.
export const drum = (rt, rb, h, seg = 12, f = 0.025) => lathe([[0, 0], [rb, 0], [rt, h], [0, h]], { seg, fillet: f, steps: 1 });
