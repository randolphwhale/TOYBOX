// Forest, option B "Old Trees": the land is wood. Its sides are bark, of one of two trees: Birch (smooth, pale, with dark marks) or Oak (chunky
// plates with deep furrows between them). On top lies a carpet of jade clover, and ivy trails down from its edge.
import * as THREE from 'three';
import { terrainMaterial } from '../terrainMaterial.js';
import { canvas, rng, soften, softField } from '../terrainPaint.js';
import { freeEdges } from './forestParts.js';
import { css, paint, mixed, hash, random, stamp, smooth, Bits, leaf, along, cross, unit, across, facing } from './forestKit.js';

const JADE = '#34b877', BIRCH = '#fff6e4', OAK = '#a08c80', PATCH = 4.4;
const TINT = { warm: [1.1, 1.05, 0.92], cool: [0.86, 0.95, 1.04], soft: [0.2, 0.8] };

function heart(g, r) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(r * 0.75, r * 0.2, r * 0.85, r * 1.15, 0, r * 0.92); g.bezierCurveTo(-r * 0.85, r * 1.15, -r * 0.75, r * 0.2, 0, 0); g.closePath(); }
// Clover: three-leaved, close together, light over dark, all in close tones
function clover() {
  return canvas(512, 512, (g, S) => { const R = rng(301), N = 1500, tmp = new THREE.Color(), deep = paint('#23a06c'), light = paint('#66d67e'); g.fillStyle = '#27a46f'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < N; i++) { const t = i / N, r = 11 + 6 * R(), a = R() * 6.283; tmp.copy(deep).lerp(light, 0.12 + 0.5 * t + 0.22 * (R() - 0.5));
      stamp(g, S, S, R() * S, R() * S, r * 1.4, a, (g) => { for (let k = 0; k < 3; k++) { g.save(); g.rotate(k * 2.0944); heart(g, r); g.fillStyle = css(tmp, 0.92); g.fill(); g.strokeStyle = 'rgba(214,255,205,0.17)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-r * 0.36, r * 0.5); g.lineTo(0, r * 0.68); g.lineTo(r * 0.36, r * 0.5); g.stroke(); g.restore(); } }); }
    soften(g, S, S, 0.7); });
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
// Oak: long wandering ridges that run up the trunk. White changes nothing: each length of trunk brings its own colour.
function oak() {
  return canvas(512, 512, (g, S) => { const R = rng(331); g.fillStyle = '#f3efea'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
    for (let i = 0; i < 150; i++) { const l = 70 + 150 * R(), dark = R() < 0.52, bend = (R() - 0.5) * 26, w = dark ? 3 + 5 * R() : 6 + 10 * R(); stamp(g, S, S, R() * S, R() * S, l, 0, (g) => { g.strokeStyle = dark ? 'rgba(104,70,60,0.24)' : 'rgba(255,255,255,0.42)'; g.lineWidth = w; g.beginPath(); g.moveTo(0, -l / 2); g.bezierCurveTo(bend, -l / 6, -bend, l / 6, 0, l / 2); g.stroke(); }); }
    soften(g, S, S, 1.6); });
}
const LENGTHS = [[2.3, 0, '#a08c80'], [1.7, 0.07, '#ab9789'], [2.7, 0.02, '#968277']];
// furrows: uneven, about a metre apart, and set over from one length of trunk to the next
const WIDTH = 1.25, furrow = (i, layer) => (i + 0.5 + (layer % 2) * 0.5 + 0.34 * (random(hash(i, layer % 2, 5))() - 0.5)) * WIDTH;
const groove = (s, layer) => { const i = Math.floor(s / WIDTH); let d = 9; for (let k = i - 2; k <= i + 1; k++) d = Math.min(d, Math.abs(s - furrow(k, layer))); return 0.13 * (1 - smooth(d / 0.2)); };

// Ivy: a stem from under the lip down the wall, leaves to its left and right
function ivy(edges) {
  const B = new Bits(), CELL = 1.15;
  for (const e of edges) { const a = e.from + 0.42, b = e.to - 0.42, line = hash(e.across, e.sg, e.at * 16, e.top * 16, 9); if (b - a < 0.3) continue; const zero = e.point(0, 0, 0), side = unit(e.point(1, 0, 0).map((x, i) => x - zero[i])), out = unit(e.point(0, 1, 0).map((x, i) => x - zero[i]));
    for (let i = Math.floor(a / CELL); i * CELL < b; i++) { const R = random(hash(line, i)), s0 = (i + 0.15 + 0.7 * R()) * CELL, clump = 0.5 + 0.5 * Math.sin(s0 * 0.7 + line % 7); if (R() > 0.25 + 0.7 * clump || s0 < a || s0 > b) continue;
      const room = e.drop(s0); if (room < 0.5) continue; const L = Math.min(room * 0.8, 0.35 + 1.7 * R() * (0.35 + 0.65 * clump)), ph = R() * 6, sway = 0.05 + 0.09 * R(), path = (t) => e.point(Math.min(b, Math.max(a, s0 + sway * Math.sin(ph + t * 4.2))), 0.045, e.lip + 0.1 - t * (L + 0.1));
      const M = Math.max(2, Math.ceil(L / 0.35)), rows = []; for (let k = 0; k <= M; k++) { const p = path(k / M), w = 0.024 * (1 - 0.5 * k / M); rows.push([along(p, [side, -w], [out, -0.03]), along(p, [out, 0.012]), along(p, [side, w], [out, -0.03])]); } B.grid(rows, () => [0.66, 0.6, 0.5], out);
      const n = Math.max(2, Math.round(L / 0.17)); for (let k = 0; k <= n; k++) { const t = (k + 0.4) / (n + 0.4), sg = k === n ? 0 : k & 1 ? 1 : -1, down = unit([side[0] * sg * 0.8, -1, side[2] * sg * 0.8]), size = (0.25 + 0.09 * R()) * (1 - 0.3 * t), c = 0.86 + 0.34 * R(); leaf(B, path(t), down, out, size, size * 0.95, { lift: 0.24, curl: 0.35, N: 3, colour: [c, c, c * 0.92] }); } } }
  return B.geometry();
}
const leafMats = new WeakMap();
const leafMat = (top, shift) => { let m = leafMats.get(top); if (!m) { m = terrainMaterial({ color: new THREE.Color('#2f9d5f'), ...TINT, freq: [1 / PATCH, 1, 1 / PATCH], shift, blades: true, sheen: 0.6 }); m.side = THREE.DoubleSide; leafMats.set(top, m); } return m; };
// A sprig of clover standing up: three heart leaves on each stem
function sprig(B, { p, n, R }) {
  const first = B.idx.length;
  const [u, v] = across(n), count = 2 + (R() * 3 | 0), turn = R() * 6.283;
  for (let k = 0; k < count; k++) { const g = turn + k / count * 6.283, off = 0.07 + 0.05 * R(), h = 0.12 + 0.12 * R(), r = 0.13 + 0.05 * R(), dir = u.map((x, i) => x * Math.cos(g) + v[i] * Math.sin(g)), top = along(p, [dir, off * 1.6], [n, h]), sd = cross(n, dir), put = (q, c, m = n) => { B.pos.push(...q); B.nor.push(...m); B.col.push(c, c, c); return B.pos.length / 3 - 1; };
    const s = [put(along(p, [dir, off], [sd, -0.012]), 0.8), put(along(p, [dir, off], [sd, 0.012]), 0.8), put(top, 0.95)]; B.idx.push(...s);
    for (let j = 0; j < 3; j++) { const q = g + j * 2.0944, d = u.map((x, i) => x * Math.cos(q) + v[i] * Math.sin(q)), e = cross(n, d), at = (l, w, up) => along(top, [d, r * l], [e, r * w], [n, r * up]), c = put(top, 0.95), m = put(at(0.86, 0, 0.12), 1.3), L = [put(at(0.5, -0.5, 0.2), 1.12), put(at(1.02, -0.36, 0.16), 1.25)], K = [put(at(0.5, 0.5, 0.2), 1.12), put(at(1.02, 0.36, 0.16), 1.25)]; B.idx.push(c, m, L[0], L[0], m, L[1], c, K[0], m, K[0], K[1], m); } }
  facing(B, first);
}
export default {
  id: 'forestTrees', label: 'Forest B: Old Trees', words: { cover: 'Clover', earth: 'Bark' }, looks: { v2: 'Oak', v1: 'Birch' },
  design: { cover: JADE, earth: { v1: BIRCH, v2: OAK } }, lipShade: 0.66, sideTop: 1.05, sideBottom: 0.8,
  cover: { paint: clover, patch: PATCH, tint: TINT, material: { sheen: 0.7 } },
  sides: { tint: { warm: [1.03, 1, 0.96], cool: [0.93, 0.9, 0.9], freq: [1 / 5, 1 / 9, 1 / 5] }, glow: 0x33291f, v1: { paint: () => birch(), plain: () => birch(true) }, v2: { paint: oak, layers: LENGTHS },
    outline: (z, x, layer) => (layer < 0 ? 0 : Math.max(groove(z, layer), groove(x + 40, layer))),
    lines: (axis, lo, hi) => { if (axis === 1) return []; const o = [], sh = axis === 0 ? 40 : 0; for (const l of [0, 1]) for (let i = Math.floor((lo + sh) / WIDTH) - 1; furrow(i, l) - sh < hi; i++) for (const d of [-0.2, -0.09, 0, 0.09, 0.2]) { const q = furrow(i, l) - sh + d; if (q > lo && q < hi) o.push(q); } return o; } },
  blades: { density: 0.07, max: 140, draw: sprig, material: ({ top, shift }) => leafMat(top, shift) },
  dress({ stretches, blocks, materials, shift }) { const g = ivy(freeEdges(stretches, blocks)); if (!g) return null; const o = new THREE.Mesh(g, leafMat(materials.cover, shift.cover)); o.castShadow = o.receiveShadow = true; return o; },
};
