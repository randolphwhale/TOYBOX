// Forest, option B "Old Trees": the land is wood. Its sides are bark, of one of two trees: Birch (smooth, pale, with dark marks) or Oak (chunky
// plates with deep furrows between them). On top lies a carpet of jade clover, and ivy trails down from its edge.
import * as THREE from 'three';
import { terrainMaterial } from '../terrainMaterial.js';
import { canvas, canvasTexture, rng, soften } from '../terrainPaint.js';
import { freeEdges } from './forestParts.js';
import { css, level, paint, hash, random, stamp, smooth, Bits, leaf, along, cross, unit, across, facing, wallSpots } from './forestKit.js';

const JADE = '#33b98c', BIRCH = '#fff6e4', OAK = '#a08c80', PATCH = 4.4;
const TINT = { warm: [1.1, 1.05, 0.92], cool: [0.86, 0.95, 1.04], soft: [0.2, 0.8] };

function heart(g, r) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(r * 0.75, r * 0.2, r * 0.85, r * 1.15, 0, r * 0.92); g.bezierCurveTo(-r * 0.85, r * 1.15, -r * 0.75, r * 0.2, 0, 0); g.closePath(); }
// Clover: three-leaved, close together, light over dark, all in close tones
function clover() {
  return canvas(512, 512, (g, S) => { const R = rng(301), N = 1500, tmp = new THREE.Color(), deep = paint('#22a27f'), light = paint('#66d892'); g.fillStyle = '#27a682'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < N; i++) { const t = i / N, r = 11 + 6 * R(), a = R() * 6.283; tmp.copy(deep).lerp(light, 0.12 + 0.5 * t + 0.22 * (R() - 0.5));
      stamp(g, S, S, R() * S, R() * S, r * 1.4, a, (g) => { for (let k = 0; k < 3; k++) { g.save(); g.rotate(k * 2.0944); heart(g, r); g.fillStyle = css(tmp, 0.92); g.fill(); g.strokeStyle = 'rgba(214,255,205,0.17)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-r * 0.36, r * 0.5); g.lineTo(0, r * 0.68); g.lineTo(r * 0.36, r * 0.5); g.stroke(); g.restore(); } }); }
    level(g, S); soften(g, S, S, 0.7); });
}
// Birch: cream, with dark marks that lie across the trunk, some fine and some broad, and here and there a strip of the warm bark below
function birch(plain = false) {
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => { g.fillStyle = BIRCH; g.fillRect(0, 0, S, H); if (plain) { g.fillStyle = '#d9b98c'; g.fillRect(0, 0, S, H); return; }
    const R = rng(311), k = 0.5; // a pixel is twice as tall as it is wide
    for (let i = 0; i < 46; i++) { const w = 40 + 90 * R(), h = (30 + 70 * R()) * k, warm = R() < 0.4; stamp(g, S, H, R() * S, R() * H, w, 0, (g) => { g.scale(1, h / w); const q = g.createRadialGradient(0, 0, 0, 0, 0, w), c = warm ? '232,190,146' : '255,250,238'; q.addColorStop(0, `rgba(${c},0.42)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-w, -w, w * 2, w * 2); }); }
    const mark = (x, y, w, h, c) => stamp(g, S, H, x, y, w, 0, (g) => { g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * 0.2, -h, w * 0.4, -h * 0.55); g.quadraticCurveTo(w * 0.8, -h * 0.3, w, 0); g.quadraticCurveTo(w * 0.3, h, -w * 0.3, h * 0.6); g.closePath(); g.fillStyle = c; g.fill(); });
    for (let i = 0; i < 250; i++) mark(R() * S, R() * H, 7 + 18 * R(), 1.6 + 1.2 * R(), 'rgba(122,96,84,0.5)');
    for (let i = 0; i < 74; i++) mark(R() * S, R() * H, 18 + 44 * R(), 2.6 + 3 * R(), 'rgba(84,68,70,0.8)');
    for (let i = 0; i < 9; i++) { const x = R() * S, y = R() * H, w = 34 + 26 * R(); mark(x, y, w * 1.3, 8, 'rgba(84,68,70,0.85)'); mark(x + 8, y - 9, w * 0.7, 4, 'rgba(84,68,70,0.7)'); }
    soften(g, S, H, 0.8); });
}
// Oak: long plates of bark, side by side and end to end like scales, with dark furrows wandering between them
const plate = (g, w, h, a, b) => { g.beginPath(); g.moveTo(0, -h / 2); g.bezierCurveTo(w * 0.55, -h * 0.44, w * (0.5 + a), -h * 0.1, w * 0.46, h * 0.16); g.bezierCurveTo(w * 0.42, h * 0.4, w * 0.2, h * 0.5, 0, h / 2); g.bezierCurveTo(-w * 0.5, h * 0.44, -w * (0.5 + b), h * 0.12, -w * 0.46, -h * 0.14); g.bezierCurveTo(-w * 0.42, -h * 0.4, -w * 0.2, -h * 0.5, 0, -h / 2); g.closePath(); };
function oak() {
  return canvas(512, 512, (g, S) => { const R = rng(331), cols = 11, rows = 3, tones = ['#a8917f', '#9c8675', '#b09987', '#a28c7c']; g.fillStyle = '#6f5a55'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < cols; i++) { const off = (i * 0.382 + 0.12 * R()) % 1; for (let j = 0; j < rows; j++) { const w = S / cols * (1.0 + 0.16 * R()), h = S / rows * (0.98 + 0.1 * R()), c = tones[(R() * 4) | 0], a = 0.12 * R(), b = 0.12 * R();
      stamp(g, S, S, (i + 0.5 + 0.14 * (R() - 0.5)) * S / cols, (j + off) * S / rows, h, (R() - 0.5) * 0.07, (g) => { plate(g, w, h, a, b); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.lineCap = 'round'; for (let k = 0; k < 7; k++) { const x = (R0(i, j, k) - 0.5) * w * 0.8, y = (R0(i, j, k + 9) - 0.5) * h * 0.7; g.strokeStyle = k & 1 ? 'rgba(236,216,196,0.26)' : 'rgba(96,74,70,0.24)'; g.lineWidth = 3 + 4 * R0(k, i, j); g.beginPath(); g.moveTo(x, y - h * 0.13); g.quadraticCurveTo(x + 5, y, x, y + h * 0.13); g.stroke(); } g.restore(); }); } }
    soften(g, S, S, 1.1); });
}
const R0 = (...k) => random(hash(...k, 61))();
// the rind of one plate: grooves that run with it
const rind = () => canvas(128, 256, (g, S, H) => { const R = rng(347); g.fillStyle = '#a8917f'; g.fillRect(0, 0, S, H); g.lineCap = 'round'; for (let i = 0; i < 30; i++) { const l = 40 + 80 * R(), dark = R() < 0.55, w = 4 + 6 * R(); stamp(g, S, H, R() * S, R() * H, l, 0, (g) => { g.strokeStyle = dark ? 'rgba(100,76,70,0.42)' : 'rgba(226,204,184,0.36)'; g.lineWidth = w; g.beginPath(); g.moveTo(0, -l / 2); g.quadraticCurveTo(7, 0, 0, l / 2); g.stroke(); }); } soften(g, S, H, 1.2); });
// plates that have lifted away from the trunk: the same shape, thick, standing a little proud of the rest
function plates(blocks) {
  const B = new Bits(), uv = [], spots = wallSpots(blocks, { cell: 0.78, room: 0.36, seed: 12 }), share = Math.min(0.62, 330 / Math.max(1, spots.length)), M = 9;
  for (const { p, n, side, up, down, R, fits } of spots) { if (R() > share) continue; const w = 0.17 + 0.07 * R(), h = Math.min(0.5 + 0.36 * R(), up + 0.05, down - 0.08), deep = 0.05 + 0.03 * R(), lean = (R() - 0.5) * 0.12, c = 0.9 + 0.22 * R(), wob = R() * 6.28; if (h < 0.26 || !fits(w * 1.1, h)) continue;
    const rows = [[1, -0.24 / deep], [1.03, 0.4], [0.76, 1], [0, 1.15]].map(([q, o]) => Array.from({ length: M }, (_, k) => { const g = k / M * 6.2832, x = Math.cos(g) * w * q * (1.12 - 0.5 * Math.abs(Math.sin(g)) ** 3 + 0.12 * Math.sin(2 * g + wob)), y = Math.sin(g) * h * (q > 0.9 ? q : 0.55 + 0.45 * q) * (q ? 1 : 0.75); uv.push(x / 0.62 + wob, y / 1.24 + wob); return along(p, [side, x + y * lean], [[0, 1, 0], y], [n, deep * o]); }));
    B.grid(rows, (i) => c * [0.5, 0.68, 1.02, 1.06][i], n, true); }
  const g = B.geometry(); if (g) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// Ivy: a stem from under the lip down the wall, leaves to its left and right
function ivy(edges) {
  const B = new Bits(), CELL = 0.85;
  for (const e of edges) { const a = e.from + 0.42, b = e.to - 0.42, line = hash(e.across, e.sg, e.at * 16, e.top * 16, 9); if (b - a < 0.3) continue; const zero = e.point(0, 0, 0), side = unit(e.point(1, 0, 0).map((x, i) => x - zero[i])), out = unit(e.point(0, 1, 0).map((x, i) => x - zero[i]));
    for (let i = Math.floor(a / CELL); i * CELL < b; i++) { const R = random(hash(line, i)), s0 = (i + 0.15 + 0.7 * R()) * CELL, clump = 0.5 + 0.5 * Math.sin(s0 * 0.7 + line % 7); if (R() > 0.35 + 0.75 * clump || s0 < a || s0 > b) continue;
      const room = e.drop(s0); if (room < 0.5) continue; const L = Math.min(room * 0.8, 0.35 + 1.7 * R() * (0.35 + 0.65 * clump)), ph = R() * 6, sway = 0.05 + 0.09 * R(), path = (t) => e.point(Math.min(b, Math.max(a, s0 + sway * Math.sin(ph + t * 4.2))), 0.045, e.lip + 0.1 - t * (L + 0.1));
      const M = Math.max(2, Math.ceil(L / 0.35)), rows = []; for (let k = 0; k <= M; k++) { const p = path(k / M), w = 0.024 * (1 - 0.5 * k / M); rows.push([along(p, [side, -w], [out, -0.03]), along(p, [out, 0.012]), along(p, [side, w], [out, -0.03])]); } B.grid(rows, () => [0.66, 0.6, 0.5], out);
      const n = Math.max(2, Math.round(L / 0.17)); for (let k = 0; k <= n; k++) { const t = (k + 0.4) / (n + 0.4), sg = k === n ? 0 : k & 1 ? 1 : -1, down = unit([side[0] * sg * 0.8, -1, side[2] * sg * 0.8]), size = (0.25 + 0.09 * R()) * (1 - 0.3 * t), c = 0.86 + 0.34 * R(); leaf(B, path(t), down, out, size, size * 0.95, { lift: 0.24, curl: 0.35, N: 3, colour: [c, c, c * 0.92] }); } } }
  return B.geometry();
}
const plateMats = new Map(), plateMat = (shift) => { const k = shift?.key || ''; if (!plateMats.has(k)) { const m = terrainMaterial({ map: canvasTexture(rind()), rotate: false, warm: [1.03, 1, 0.96], cool: [0.93, 0.9, 0.9], freq: [1 / 5, 1 / 9, 1 / 5], shift }); m.emissive.set(0x33291f); plateMats.set(k, m); } return plateMats.get(k); };
const leafMats = new WeakMap();
const leafMat = (top, shift) => { let m = leafMats.get(top); if (!m) { m = terrainMaterial({ color: new THREE.Color('#2da376'), ...TINT, freq: [1 / PATCH, 1, 1 / PATCH], shift, blades: true, sheen: 0.6 }); m.side = THREE.DoubleSide; leafMats.set(top, m); } return m; };
// A sprig of clover standing up: three heart leaves on each stem
function sprig(B, { p, n, R }) {
  const first = B.idx.length;
  const [u, v] = across(n), count = 2 + (R() * 3 | 0), turn = R() * 6.283;
  for (let k = 0; k < count; k++) { const g = turn + k / count * 6.283, off = 0.07 + 0.05 * R(), h = 0.12 + 0.12 * R(), r = 0.13 + 0.05 * R(), dir = u.map((x, i) => x * Math.cos(g) + v[i] * Math.sin(g)), top = along(p, [dir, off * 1.6], [n, h]), sd = cross(n, dir), put = (q, c, m = n) => { B.pos.push(...q); B.nor.push(...m); B.col.push(c, c, c); return B.pos.length / 3 - 1; };
    const s = [put(along(p, [dir, off], [sd, -0.012]), 0.8), put(along(p, [dir, off], [sd, 0.012]), 0.8), put(top, 0.95)]; B.idx.push(...s);
    for (let j = 0; j < 3; j++) { const q = g + j * 2.0944, d = u.map((x, i) => x * Math.cos(q) + v[i] * Math.sin(q)), e = cross(n, d), at = (l, w, up) => along(top, [d, r * l], [e, r * w], [n, r * up]), c = put(top, 0.95), m = put(at(0.86, 0, -0.22), 1.3), L = [put(at(0.5, -0.5, -0.2), 1.15), put(at(1.02, -0.36, -0.42), 1.3)], K = [put(at(0.5, 0.5, -0.2), 1.15), put(at(1.02, 0.36, -0.42), 1.3)]; B.idx.push(c, m, L[0], L[0], m, L[1], c, K[0], m, K[0], K[1], m); } }
  facing(B, first);
}
export default {
  id: 'forestTrees', label: 'Forest B: Old Trees', words: { cover: 'Clover', earth: 'Bark' }, vary: { label: 'Tree', v2: { label: 'Oak' }, v1: { label: 'Birch', sides: { glow: 0x4a4034 } } },
  design: { cover: JADE, earth: { v1: BIRCH, v2: OAK } }, lipShade: 0.66, sideTop: 1.05, sideBottom: 0.8,
  cover: { paint: clover, patch: PATCH, tint: TINT, material: { sheen: 0.7 } },
  sides: { tint: { warm: [1.03, 1, 0.96], cool: [0.93, 0.9, 0.9], freq: [1 / 5, 1 / 9, 1 / 5] }, glow: 0x33291f, v1: { paint: () => birch(), plain: () => birch(true) }, v2: { paint: oak, plain: () => canvas(8, 8, (g) => { g.fillStyle = '#c4a98c'; g.fillRect(0, 0, 8, 8); }), layers: [[99, 0, '#ffffff']] } },
  blades: { density: 0.07, max: 140, draw: sprig, material: ({ top, shift }) => leafMat(top, shift) },
  dress({ stretches, blocks, mode, materials, shift }) { const out = [], add = (g, m) => { if (!g) return; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = o.userData.sunk = true; out.push(o); };
    add(ivy(freeEdges(stretches, blocks)), leafMat(materials.cover, shift.cover)); if (mode === 'v2') add(plates(blocks), plateMat(shift.earth)); return out; },
};
