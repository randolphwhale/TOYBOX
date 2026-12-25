// Forest, option D "Treetops": the land is the crown of a huge tree. Bright foliage on top, rounded clumps of it billowing over the edge. The sides are
// either Leaves (shingled with big leaves, like a hedge) or Boughs (shady depths with thick branches winding across them).
import * as THREE from 'three';
import { terrainMaterial } from '../terrainMaterial.js';
import { canvas, canvasTexture, rng, soften, softField } from '../terrainPaint.js';
import { freeEdges } from './forestParts.js';
import { bark } from './forestPaint.js';
import { css, paint, hash, random, stamp, leafPath, smooth, Bits, leaf, along, cross, unit, across, wallSpots, facing } from './forestKit.js';

const LIME = '#86d144', LEAF = '#3f9f4c', DEPTH = '#2c7350', PATCH = 5;
const TINT = { warm: [1.08, 1.03, 0.9], cool: [0.8, 0.94, 0.98], soft: [0.18, 0.82] };
// foliage from above: roundish leaves lying over one another every way
function crown() {
  return canvas(512, 512, (g, S) => { const R = rng(501), N = 1000, deep = paint('#5fb63a'), light = paint('#b0e352'), t = new THREE.Color(); g.fillStyle = '#6bbd3a'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < N; i++) { const l = 32 + 18 * R(), w = l * 0.8, a = R() * 6.283; t.copy(deep).lerp(light, Math.min(1, 0.2 + 0.5 * i / N + 0.32 * R())); stamp(g, S, S, R() * S, R() * S, l * 1.1, a, (g) => { leafPath(g, l * 1.05, w * 1.12, 0.7); g.fillStyle = 'rgba(52,124,44,0.16)'; g.fill(); leafPath(g, l, w, 0.7); g.fillStyle = css(t); g.fill(); g.strokeStyle = 'rgba(236,255,170,0.26)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 2); g.lineTo(0, l * 0.8); g.stroke(); }); }
    soften(g, S, S, 0.7); });
}
// a hedge from the side: leaves hanging in loose rows, each lighter towards its tip, the gaps between them deep and cool
function hedge() {
  return canvas(512, 512, (g, S) => { const R = rng(511); g.fillStyle = '#27704a'; g.fillRect(0, 0, S, S); const cols = ['#3d9b4b', '#48a84b', '#358f4e', '#55b24c'], rows = 13, n = 12, list = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) list.push([(i + (j & 1) / 2 + 0.5 * (R() - 0.5)) * S / n, S - (j + 0.4 * (R() - 0.5)) * S / rows]);
    // from the lowest row up, and round again for the seam: upper leaves lie over lower ones
    for (const [x, y] of list) { const l = 66 + 16 * R(), w = 46 + 10 * R(), a = (R() - 0.5) * 0.7, c = cols[(R() * 4) | 0]; stamp(g, S, S, x, y, l * 1.1, a, (g) => { leafPath(g, l * 1.06, w * 1.14, 0.6); g.fillStyle = 'rgba(20,74,58,0.32)'; g.fill(); leafPath(g, l, w, 0.6); const q = g.createLinearGradient(0, 0, 0, l), k = paint(c); q.addColorStop(0, css(k.clone().lerp(paint('#27704a'), 0.6))); q.addColorStop(1, css(k.clone().lerp(paint('#8ed35a'), 0.24))); g.fillStyle = q; g.fill(); g.strokeStyle = 'rgba(190,240,140,0.22)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, l * 0.12); g.lineTo(0, l * 0.88); g.stroke(); }); }
    soften(g, S, S, 0.8); });
}
// the shade inside the crown: dim leaves far back, no hard edges
function depths(plain = false) {
  return canvas(plain ? 8 : 512, plain ? 8 : 1024, (g, S, H) => { g.fillStyle = DEPTH; g.fillRect(0, 0, S, H); if (plain) return; const R = rng(521);
    for (let i = 0; i < 900; i++) { const l = 40 + 34 * R(), w = l * 0.62, up = i / 900, c = R() < 0.5 ? '66,142,84' : '30,96,82'; stamp(g, S, H, R() * S, R() * H, l, 0, (g) => { g.scale(1, 0.5); g.rotate((R0(i) - 0.5) * 1.8); leafPath(g, l, w); g.fillStyle = `rgba(${c},${0.2 + 0.2 * up})`; g.fill(); }); }
    soften(g, S, H, 1); });
}
const R0 = (i) => random(hash(i, 77))();

// clumps of foliage along the edge: flattened balls, no higher than the ground they belong to
function clumps(edges, tile) {
  const B = new Bits(), uv = [], CELL = 0.62, U = 7, V = 6;
  for (const e of edges) { const a = e.from + 0.12, b = e.to - 0.12, line = hash(e.across, e.sg, e.at * 16, e.top * 16, 31), zero = e.point(0, 0, 0) , front = unit(e.point(0, 1, 0).map((x, i) => x - zero[i])); if (b - a < 0.2) continue;
    for (let i = Math.floor(a / CELL); i * CELL < b; i++) { const R = random(hash(line, i)), s = Math.min(b, Math.max(a, (i + 0.2 + 0.6 * R()) * CELL)); if ((i + 1) * CELL < a) continue; const room = e.drop(s), big = R(), w = 0.36 + 0.16 * big, hang = Math.min(0.1 + 0.34 * big * (0.6 + 0.5 * Math.sin(s * 1.3 + line % 5)), room * 0.6), h = (e.t + hang) / 2, y = e.top - 0.012 - h, deep = 0.2 + 0.08 * R(), rows = []; if (h < 0.08) continue;
      for (let j = 0; j <= V; j++) { const p = -Math.PI / 2 + Math.PI * j / V; rows.push(Array.from({ length: U }, (_, k) => { const g = Math.PI * k / (U - 1), pt = e.point(s - Math.cos(g) * Math.cos(p) * w, 0.05 + Math.sin(g) * Math.cos(p) * deep, y + Math.sin(p) * h); const run = e.top + 0.2 - pt[1]; uv.push(...(e.across === 0 ? [(e.at + e.sg * run) / tile, pt[2] / tile] : [pt[0] / tile, (e.at + e.sg * run) / tile])); return pt; })); }
      B.grid(rows, (j) => 0.6 + 0.42 * smooth(j / V * 1.25), front); } }
  const g = B.geometry(); if (g) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
const mats = new Map(), kept = (key, make) => { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); };
const leafMat = (hex, shift) => kept(hex + (shift?.key || ''), () => { const m = terrainMaterial({ color: new THREE.Color(hex), ...TINT, freq: [1 / PATCH, 1 / PATCH, 1 / PATCH], shift, blades: true, sheen: 0.5 }); m.side = THREE.DoubleSide; m.emissive.set(0x0a1c0c); return m; });
const wood = () => kept('wood', () => Object.assign(terrainMaterial({ map: canvasTexture(bark()), color: 0xf0d8c8, rotate: false, warm: [1.05, 1, 0.95], cool: [0.9, 0.88, 0.88] }), { emissive: new THREE.Color(0x2c1a10) }));
// leaves of the hedge that stand proud of it
function shingles(blocks) {
  const B = new Bits(), spots = wallSpots(blocks, { cell: 0.72, room: 0.24, seed: 5 }), share = Math.min(1, 900 / Math.max(1, spots.length));
  for (const { p, n, side, up, down, R } of spots) { if (R() > share * 0.9) continue; const l = Math.min(0.5 + 0.16 * R(), down + 0.3), lean = (R() - 0.5) * 0.9, c = 0.84 + 0.42 * R(), q = along(p, [[0, 1, 0], Math.min(0.15, up)]); leaf(B, q, unit([side[0] * lean, -1, side[2] * lean]), n, l, l * 0.72, { lift: 0.24, curl: 0.4, N: 3, colour: [c, c, c * 0.9] }); }
  return B.geometry();
}
// boughs: they come out of the shade, wind along the wall and go back in, with a few leaves on them
function boughs(blocks) {
  const W = new Bits(), L = new Bits(), uv = [], spots = wallSpots(blocks, { cell: 1.5, room: 0.35, share: 0.9, seed: 8 }), share = Math.min(1, 150 / Math.max(1, spots.length)), M = 7, K = 10;
  const inside = (p, n) => blocks.some((b) => [0, 1, 2].every((a) => p[a] - n[a] * 0.12 > b.lo[a] + (n[a] ? 0 : 0.12) && p[a] - n[a] * 0.12 < b.hi[a] - (n[a] ? 0 : 0.12)));
  for (const { p, n, side, R } of spots) { if (R() > share) continue; const len = 1.9 + 1.5 * R(), a = (R() < 0.5 ? -1 : 1) * (0.15 + 0.5 * R()), bend = (R() - 0.5) * 0.9, r = 0.13 + 0.09 * R(), dir = [side[0] * Math.cos(a), Math.sin(a), side[2] * Math.cos(a)], rise = [-side[0] * Math.sin(a), Math.cos(a), -side[2] * Math.sin(a)], mid = (t) => along(p, [dir, (t - 0.5) * len], [rise, bend * (0.25 - (t - 0.5) ** 2) * 1.6]); if (!inside(mid(0), n) || !inside(mid(1), n) || !inside(mid(0.5), n)) continue; const rows = [];
    for (let i = 0; i <= K; i++) { const t = i / K, o = 0.07 - 0.34 * Math.pow(Math.abs(2 * t - 1), 3.2), c = along(mid(t), [n, o]), rr = r * (1.1 - 0.4 * t) * (1 + 0.1 * Math.sin(t * 17 + r * 90)); rows.push(Array.from({ length: M }, (_, k) => { const g = k / M * 6.2832; uv.push(k / M, t * len / 1.6); return along(c, [rise, Math.cos(g) * rr], [n, Math.sin(g) * rr]); })); }
    W.grid(rows, (i, k) => 0.74 + 0.4 * smooth(0.5 + 0.5 * Math.cos(k / M * 6.2832 - 0.6)), 'round', true);
    for (let k = 0; k < 6; k++) { const t = 0.24 + 0.1 * k + 0.04 * R(), sg = k & 1 ? 1 : -1, d = unit([dir[0] * 0.6 + rise[0] * sg, dir[1] * 0.6 + rise[1] * sg - 0.35, dir[2] * 0.6 + rise[2] * sg]), l = 0.36 + 0.14 * R(), c = 0.9 + 0.4 * R(); leaf(L, along(mid(t), [n, 0.1]), d, n, l, l * 0.7, { lift: 0.18, curl: 0.3, N: 3, colour: [c, c, c * 0.9] }); } }
  const g = W.geometry(); if (g) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return [g, L.geometry()];
}
// on top: a shoot of two or three young leaves
function shoot(B, { p, n, R }) {
  const [u, v] = across(n), k = 2 + (R() * 2 | 0), turn = R() * 6.283, L = new Bits();
  for (let i = 0; i < k; i++) { const g = turn + i / k * 6.283, d = u.map((x, q) => x * Math.cos(g) + v[q] * Math.sin(g)), dir = unit(along([0, 0, 0], [d, 1], [n, 0.75])), out = unit(along(n, [dir, -(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2])])), l = 0.34 + 0.14 * R(), c = 1 + 0.25 * R(); leaf(L, p, dir, out, l, l * 0.62, { lift: 0.1, curl: 0.7, N: 3, colour: [c, c, c * 0.85] }); }
  const at = B.pos.length / 3; B.pos.push(...L.pos); B.col.push(...L.col); for (let i = 0; i < L.pos.length; i += 3) B.nor.push(...n); const first = B.idx.length; B.idx.push(...L.idx.map((x) => x + at)); facing(B, first);
}
export default {
  id: 'forestCanopy', label: 'Forest D: Treetops', words: { cover: 'Leaves', earth: 'Shade' }, looks: { v2: 'Hedge', v1: 'Boughs' },
  design: { cover: LIME, earth: { v1: DEPTH, v2: LEAF } }, lipShade: 0.7, sideTop: 1.06, sideBottom: 0.8,
  cover: { paint: crown, patch: PATCH, tint: TINT, material: { sheen: 0.5 } },
  sides: { tint: { warm: [1.08, 1.03, 0.92], cool: [0.84, 0.92, 0.98], freq: [1 / 5, 1 / 5, 1 / 5] }, glow: 0x0c2414, v1: { paint: () => depths(), plain: () => depths(true) }, v2: { paint: hedge, plain: () => canvas(8, 8, (g) => { g.fillStyle = LEAF; g.fillRect(0, 0, 8, 8); }), layers: [[99, 0, '#ffffff']] } },
  blades: { density: 0.09, max: 170, draw: shoot, material: ({ shift }) => leafMat('#86cc3e', shift) },
  dress({ stretches, blocks, mode, K, materials, shift }) { const out = [], add = (g, m) => { if (!g) return; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; out.push(o); };
    add(clumps(freeEdges(stretches, blocks), K.texM), materials.cover); if (mode === 'v2') add(shingles(blocks), leafMat('#46a34c', shift.earth)); else { const [w, l] = boughs(blocks); add(w, wood()); add(l, leafMat('#4aa84c', shift.earth)); } return out; },
};
