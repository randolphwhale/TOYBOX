// Hats that sit over hair without the hair coming through. Any hat on any head: the hair is pressed in under the hat, and bulges out again below it.
//   poke(point, hat)              how far a point stands out through the hat (0 or less: it is under it, or below the brim). Hat space
//   tuckHair(geo, toHat, hat)     moves the hair's own points in until nothing pokes. toHat: hair space to hat space
//   hatShell(meshes, toHat)       the triangles of a hat, gathered once
import * as THREE from 'three';
const GAP = 0.02, v = new THREE.Vector3(), w = new THREE.Vector3();
export function hatShell(parts) { // parts: [{ geo, matrix (to hat space) }]
  const T = []; for (const { geo, matrix } of parts) { const p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count, q = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(matrix); q.push([v.x, v.y, v.z]); } for (let i = 0; i < n; i += 3) T.push([0, 1, 2].map((k) => q[ix ? ix.getX(i + k) : i + k])); }
  const list = T.map(([a, b, c]) => ({ a, b, c, lo: Math.min(a[1], b[1], c[1]), hi: Math.max(a[1], b[1], c[1]) })).filter((t) => t.hi - t.lo > 1e-6);
  let lo = Infinity, hi = -Infinity; for (const t of list) { lo = Math.min(lo, t.lo); hi = Math.max(hi, t.hi); } // by height, so that only the triangles at a point's height are asked
  const rows = Array.from({ length: ROWS }, () => []), k = ROWS / (hi - lo || 1), row = (y) => Math.min(ROWS - 1, Math.floor((y - lo) * k));
  for (const t of list) for (let i = row(t.lo); i <= row(t.hi); i++) rows[i].push(t); return Object.assign(list, { at: (y) => (y < lo || y > hi ? [] : rows[row(y)]) });
}
const ROWS = 48;
// the hat's outside, seen from its middle line at height y in the direction (dx, dz): the furthest it reaches, or -1 where there is no hat
function reach(shell, y, dx, dz) {
  if (shell.grid) { const a = Math.round((Math.atan2(dx, dz) / (Math.PI * 2) + 1) * AROUND) % AROUND, i = Math.floor((y - shell.y0) / shell.dy); return i < 0 || i >= UP ? -1 : shell.grid[i * AROUND + a]; }
  let far = -1; for (const t of shell.at(y)) { if (y < t.lo || y > t.hi) continue;
    const s = []; for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) { if ((p[1] <= y) === (q[1] <= y)) continue; const k = (y - p[1]) / (q[1] - p[1]); s.push([p[0] + (q[0] - p[0]) * k, p[2] + (q[2] - p[2]) * k]); } if (s.length < 2) continue;
    const [p, q] = s, a = p[0] * dz - p[1] * dx, b = q[0] * dz - q[1] * dx; if ((a < 0) === (b < 0)) continue; const k = a / (a - b), r = (p[0] + (q[0] - p[0]) * k) * dx + (p[1] + (q[1] - p[1]) * k) * dz; if (r > far) far = r; }
  return far;
}
// the same, looked up in a table: exact enough to press hair in, and quick enough to do while playing
const AROUND = 72, UP = 64;
export function quickShell(shell) {
  let y0 = Infinity, y1 = -Infinity; for (const t of shell) { y0 = Math.min(y0, t.lo); y1 = Math.max(y1, t.hi); } const dy = (y1 - y0) / UP || 1, grid = new Float32Array(UP * AROUND);
  for (let i = 0; i < UP; i++) for (let a = 0; a < AROUND; a++) { const g = a / AROUND * Math.PI * 2; grid[i * AROUND + a] = reach(shell, y0 + (i + 0.5) * dy, Math.sin(g), Math.cos(g)); }
  return { grid, y0, dy };
}
export function poke(p, shell, gap = 0) { const r = Math.hypot(p.x, p.z); if (r < 0.05) return 0; const far = reach(shell, p.y, p.x / r, p.z / r); return far < 0 ? 0 : r - (far - gap); }
export function tuckHair(geo, toHat, shell) {
  const pos = geo.attributes.position, back = toHat.clone().invert(), P = [], at = new Map(), who = []; // points that share a place move together, so seams stay shut
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const key = v.toArray().map((x) => Math.round(x * 1e4)).join(); if (!at.has(key)) { at.set(key, P.length); P.push(v.clone().applyMatrix4(toHat)); } who.push(at.get(key)); }
  const E = new Set(), ix = geo.index, n = ix ? ix.count : pos.count; for (let i = 0; i < n; i += 3) for (let k = 0; k < 3; k++) { const a = who[ix ? ix.getX(i + k) : i + k], b = who[ix ? ix.getX(i + (k + 1) % 3) : i + (k + 1) % 3]; if (a !== b) E.add(Math.min(a, b) * 1e5 + Math.max(a, b)); }
  const pull = (p, d) => { const r = Math.hypot(p.x, p.z), k = Math.max(0.2, 1 - d / Math.max(r, 1e-6)); p.x *= k; p.z *= k; }; let moved = false;
  for (const p of P) { const d = poke(p, shell, GAP); if (d > 0) { pull(p, d); moved = true; } }
  for (let turn = 0; turn < 24; turn++) { let any = false; // an edge from under the hat to a bulge below it may still cross the hem
    for (const e of E) { const a = P[Math.floor(e / 1e5)], b = P[e % 1e5]; if (a.y === b.y && turn) continue; for (const t of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) { const d = poke(w.copy(a).lerp(b, t), shell, GAP * 0.5); if (d > 1e-4) { const A = Math.hypot(a.x, a.z), B = Math.hypot(b.x, b.z), s = A > B ? 1 - t : t; pull(A > B ? a : b, d / Math.max(0.35, s)); any = moved = true; } } }
    if (!any) break; }
  if (!moved) return geo; const out = geo.clone(), q = out.attributes.position; for (let i = 0; i < q.count; i++) { v.copy(P[who[i]]).applyMatrix4(back); q.setXYZ(i, v.x, v.y, v.z); } return out;
}
