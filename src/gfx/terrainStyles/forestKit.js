// What the forest designs share: painting shapes that tile, finding bare walls, and small models that stick out of a wall or an edge.
import * as THREE from 'three';
import { rng } from '../terrainPaint.js';
export const css = (c, a = 1) => `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${a})`;
export const paint = (hex) => { const c = new THREE.Color(); c.setStyle(hex, THREE.LinearSRGBColorSpace); return c; }; // plain sRGB numbers, for the canvas
export const mixed = (a, b, t) => paint(a).lerp(paint(b), t);
export const hash = (...q) => { let h = 2166136261; for (const x of q) { h ^= Math.imul((x | 0) + 0x9e37, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); } return (h ^ (h >>> 16)) >>> 0; };
export const random = (s) => rng(s >>> 0);
export const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// draw(g) with its middle at x, y, turned by a, on every copy of the tile it reaches; reach = its radius
export function stamp(g, S, H, x, y, reach, a, draw) {
  for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) { const X = x + ox, Y = y + oy; if (X < -reach || X > S + reach || Y < -reach || Y > H + reach) continue; g.save(); g.translate(X, Y); g.rotate(a); draw(g); g.restore(); }
}
// Take the broad light and dark parts out of a finished tile, so that nothing in it shows up again and again on a wide floor. Its leaves and their tones stay.
export function level(g, S, N = 8) {
  const im = g.getImageData(0, 0, S, S), d = im.data, low = new Float32Array(N * N * 3), mean = [0, 0, 0], q = S / N;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) { const v = d[(y * S + x) * 4 + c]; low[(((y / q) | 0) * N + ((x / q) | 0)) * 3 + c] += v / q / q; mean[c] += v / S / S; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / q - 0.5 + N, v = y / q - 0.5 + N, i = u | 0, j = v | 0, a = u - i, b = v - j, at = (m, n, c) => low[((n % N) * N + (m % N)) * 3 + c]; for (let c = 0; c < 3; c++) { const k = (y * S + x) * 4 + c, l = (at(i, j, c) * (1 - a) + at(i + 1, j, c) * a) * (1 - b) + (at(i, j + 1, c) * (1 - a) + at(i + 1, j + 1, c) * a) * b; d[k] += mean[c] - l; } }
  g.putImageData(im, 0, 0);
}
// a leaf lying along +y from its stalk at 0, l long and w wide
export function leafPath(g, l, w, tip = 0.62) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w * 0.75, l * 0.08, w * 0.62, l * tip, 0, l); g.bezierCurveTo(-w * 0.62, l * tip, -w * 0.75, l * 0.08, 0, 0); g.closePath(); }

// Even, slightly uneven spots on every bare wall: [{ p, n, s (along the wall), side (unit, along), y, fits(w, h) (does something that wide and high, half of each, lie on open wall all round?), up (metres to the cover's lip above, or to the wall's top), down (metres to the ground), R }].
// The lattice is fixed to the wall's plane, so resizing a block leaves the rest where they were.
export function wallSpots(blocks, { cell, share = 1, room = 0.3, lip = 0.42, seed = 0 }) {
  const solid = (p) => blocks.some((b) => [0, 1, 2].every((a) => p[a] > b.lo[a] + 0.002 && p[a] < b.hi[a] - 0.002)), out = [];
  for (const b of blocks) for (const [name, a, sg] of [['front', 2, 1], ['back', 2, -1], ['right', 0, 1], ['left', 0, -1]]) { if (b.faces.includes(name)) continue;
    const q = a === 0 ? 2 : 0, plane = sg > 0 ? b.hi[a] : b.lo[a], key = hash(a, sg, Math.round(plane * 16), seed), at = (s, y, o) => { const p = []; p[a] = plane + sg * o; p[1] = y; p[q] = s; return p; };
    for (let i = Math.floor(b.lo[q] / cell); i * cell < b.hi[q]; i++) for (let j = Math.floor(b.lo[1] / cell); j * cell < b.hi[1]; j++) { const R = random(hash(key, i, j)), go = R() < share, s = (i + (j & 1 ? 0.5 : 0) + 0.2 + 0.6 * R()) * cell, y = (j + 0.2 + 0.6 * R()) * cell;
      if (!go || s < b.lo[q] || s >= b.hi[q] || y < b.lo[1] || y >= b.hi[1]) continue;
      if ([[-room, 0], [room, 0], [0, -room], [0, room]].some(([x, z]) => solid(at(s + x, y + z, 0.1)) || !solid(at(s + x, y + z, -0.1)))) continue; // clear of corners, of the ground and of anything in front
      let top = 0; while (top < 8 && solid(at(s, y + top + 0.1, -0.1))) top += 0.1; const covered = blocks.some((c) => c.faces.includes('top') && Math.abs(c.hi[1] - y - top) < 0.12); if (covered) top -= lip; if (top < room * 0.8) continue;
      const n = [0, 0, 0], side = [0, 0, 0]; n[a] = sg; side[q] = 1; let down = 0; while (down < 8 && !solid(at(s, y - down, 0.1)) && y - down > b.lo[1]) down += 0.1; if (b.faces.includes('bottom') && y - down < b.lo[1] + 0.1) down -= lip; out.push({ p: at(s, y, 0), n, side, s, y, up: top, down, R, fits: (w, h) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => { const u = s + w * Math.cos(k * 0.7854), v = y + h * Math.sin(k * 0.7854); return solid(at(u, v, -0.1)) && !solid(at(u, v, 0.1)); }) }); } }
  return out;
}

// Small models without a painting: position, normal and brightness (or a colour).
export class Bits {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  // a skin over rows of points, brightness (or colour) from cols(row, point). front: a direction the skin faces, or 'round' for a tube that faces away from its middle
  grid(rows, cols, front, closed = false) { let f = 0; for (let i = 0; i < rows.length - 1; i++) { const r = rows[i], n = r.length, mid = front === 'round' ? [0, 1, 2].map((a) => r.reduce((s, p) => s + p[a], 0) / n) : null; for (let k = 0; k < (closed ? n : n - 1); k++) { const a = r[k], b = r[(k + 1) % n], c = rows[i + 1][k], N = cross(sub(b, a), sub(c, a)), w = mid ? sub(a, mid) : front; f += N[0] * w[0] + N[1] * w[1] + N[2] * w[2]; } } const flip = f < 0;
    const at = rows.map((r, i) => r.map((p, k) => { this.pos.push(...p); this.nor.push(0, 0, 0); const c = cols(i, k); this.col.push(...(Array.isArray(c) ? c : [c, c, c])); return this.pos.length / 3 - 1; })), n = rows[0].length, m = closed ? n : n - 1;
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < m; k++) { const l = (k + 1) % n, [a, b, c, d] = [at[i][k], at[i][l], at[i + 1][k], at[i + 1][l]]; flip ? this.idx.push(a, c, b, b, c, d) : this.idx.push(a, b, c, b, d, c); } return at; }
  geometry() { if (!this.idx.length) return null; const g = new THREE.BufferGeometry(), f = (a) => new THREE.Float32BufferAttribute(a, 3); g.setAttribute('position', f(this.pos)); g.setIndex(this.idx); g.computeVertexNormals(); g.setAttribute('color', f(this.col));
    const P = this.pos, I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map((v) => P.slice(v * 3, v * 3 + 3)), same = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6; if (!same(a, b) && !same(b, c) && !same(a, c)) keep.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(keep); return g; }
}
// turn every triangle from `first` on to face the way its points say they do
export function facing(B, first) { const P = B.pos, I = B.idx, at = (i) => P.slice(i * 3, i * 3 + 3); for (let i = first; i < I.length; i += 3) { const a = at(I[i]), N = cross(sub(at(I[i + 1]), a), sub(at(I[i + 2]), a)); let d = 0; for (const v of [I[i], I[i + 1], I[i + 2]]) for (let k = 0; k < 3; k++) d += N[k] * B.nor[v * 3 + k]; if (d < 0) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; } }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const along = (p, ...terms) => { const q = [...p]; for (const [v, k] of terms) for (let i = 0; i < 3; i++) q[i] += v[i] * k; return q; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
// two directions across n
export const across = (n) => { const u = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)); return [u, cross(n, u)]; };
// One leaf: from its stalk p towards `down`, lifted off along `out`, folded a little along its rib. Seen from both sides (its material is double sided).
export function leaf(B, p, down, out, l, w, { lift = 0.2, curl = 0.3, colour = [1, 1, 1], fold = 0.22, N = 4 } = {}) {
  const side = cross(out, down), rows = [], sh = [];
  for (let i = 0; i <= N; i++) { const t = i / N, half = w / 2 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(t, 0.8))), 0.75) * (i === N ? 0 : 1), o = l * (lift * Math.sin(t * 1.9) - curl * t * t * 0.5), m = along(p, [down, l * t * (1 - 0.1 * curl * t)], [out, o + 0.015]);
    rows.push([along(m, [side, -half], [out, -half * fold]), m, along(m, [side, half], [out, -half * fold])]); sh.push(0.72 + 0.4 * t); }
  B.grid(rows, (i, k) => colour.map((c) => c * sh[i] * (k === 1 ? 1.07 : 1)), out);
}
