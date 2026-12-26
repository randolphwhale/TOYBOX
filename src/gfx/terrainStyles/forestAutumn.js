// Forest, option C "Autumn": a deep drift of big fallen leaves, orange, gold and red, spilling over the edge. Golden: orange and gold
// leaves over dark earth packed with round grey stones. Crimson: red leaves over year upon year of pressed old ones. Little toadstools stand on top.
import * as THREE from 'three';
import { terrainMaterial } from '../terrainMaterial.js';
import { canvas, rng, soften, softField } from '../terrainPaint.js';
import { freeEdges } from './forestParts.js';
import { css, level, hash, random, stamp, leafPath, smooth, Bits, leaf, along, unit, across, wallSpots, facing } from './forestKit.js';

const GOLD = '#ee9a34', SOIL = '#96705c', PLUM = '#925a4c', PATCH = 5;
const TONES = ['#f0a23a', '#ec9434', '#f0ac42', '#e78a33', '#ee9a37', '#e27c32', '#f2b448'];
const CRIMSON = '#cf4a35', REDS = ['#d2503a', '#c43f34', '#da6040', '#cb4836', '#bb3a38', '#e07048', '#d0553a'];
const drift = (tones, bed, edge) => () => {
  return canvas(512, 512, (g, S) => { const R = rng(401); g.fillStyle = bed; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) { const l = 54 + 34 * R(), w = l * (0.5 + 0.2 * R()), c = tones[(R() * tones.length) | 0], a = R() * 6.283, x = R() * S, y = R() * S;
      stamp(g, S, S, x, y, l * 1.1, a, (g) => { g.save(); g.translate(1.2, 1.2); leafPath(g, l * 1.03, w * 1.1); g.fillStyle = edge; g.fill(); g.restore(); leafPath(g, l, w); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,226,150,0.24)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 2); g.lineTo(0, l * 0.86); g.stroke(); }); }
    level(g, S); soften(g, S, S, 0.7); });
};
// dark crumbly earth for between the stones
function soil() { return canvas(256, 256, (g, S) => { g.fillStyle = '#f2eeee'; g.fillRect(0, 0, S, S); softField(g, S, 411, 46, 14, 40, ['#ffffff', '#cbb9bb'], '55'); soften(g, S, S, 1); }); }
// pressed leaves: long thin lenses lying flat, in slow bands from plum to ochre
function pressed(plain = false) {
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => { const R = rng(421), cols = ['#8d5349', '#a4654a', '#7c4a4a', '#b57a4a', '#94584a', '#a86a48']; g.fillStyle = PLUM; g.fillRect(0, 0, S, H); let y = 0, prev = -1; const bands = []; while (y < H) { const h = 26 + 34 * R(); bands.push([y, h]); y += h; } const sc = H / y;
    bands.forEach((b, i) => { let c; do c = (R() * cols.length) | 0; while (c === prev || (i === bands.length - 1 && c === bands[0][2])); prev = b[2] = c; const p = R() * 6.28, q = R() * 6.28; g.fillStyle = cols[c]; if (plain) { g.fillRect(0, b[0] * sc, S, b[1] * sc + 2); return; } for (const oy of [0, -H]) { g.beginPath(); g.moveTo(0, (b[0] + b[1]) * sc + 8 + oy); for (let x = 0; x <= S; x += 8) g.lineTo(x, b[0] * sc + oy + 2.6 * Math.sin(x / S * 6.2832 + p) + 1.6 * Math.sin(x / S * 12.566 + q)); g.lineTo(S, (b[0] + b[1]) * sc + 8 + oy); g.fill(); } });
    if (plain) return; for (let i = 0; i < 620; i++) { const w = 22 + 34 * R(), h = 3 + 3.4 * R(), c = ['216,140,80', '110,58,62', '236,176,96', '150,84,66'][(R() * 4) | 0]; stamp(g, S, H, R() * S, R() * H, w, (R() - 0.5) * 0.1, (g) => { g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(0, -h * 1.7, w, 0); g.quadraticCurveTo(0, h * 0.9, -w, 0); g.fillStyle = `rgba(${c},0.42)`; g.fill(); }); }
    soften(g, S, H, 0.8); });
}
const HUES = [[1, 0.62, 0.2], [0.93, 0.42, 0.13], [1, 0.76, 0.28], [0.83, 0.27, 0.12], [0.98, 0.55, 0.17]]; // measured from white
const mats = new Map(), loose = (key, make) => { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); };
// the maker's colour carries over to the loose leaves: they are the drift's colour, lighter, darker and redder
const leafMat = (shift, hex) => loose(hex + (shift?.key || ''), () => { const m = terrainMaterial({ color: new THREE.Color(hex), warm: [1.04, 1.02, 0.95], cool: [0.96, 0.92, 0.92], shift, blades: true, sheen: 0.4 }); m.side = THREE.DoubleSide; return m; });
const DRIFT = [[1, 1, 1], [1.02, 0.82, 0.8], [1.1, 1.16, 1.2], [0.97, 0.62, 0.62], [1.05, 1.05, 0.9]];
const stoneMat = () => loose('stone', () => { const m = terrainMaterial({ color: new THREE.Color('#a6a6ac'), warm: [1.06, 1.03, 0.98], cool: [0.9, 0.93, 1], freq: [0.7, 0.7, 0.7], blades: true }); m.emissive.set(0x20222c); return m; });

// leaves that spill over the edge: a thick uneven fringe of two rows, the upper over the lower
function spill(edges) {
  const B = new Bits(), CELL = 0.3;
  for (const e of edges) { const a = e.from + 0.2, b = e.to - 0.2, line = hash(e.across, e.sg, e.at * 16, e.top * 16, 21), zero = e.point(0, 0, 0), side = unit(e.point(1, 0, 0).map((x, i) => x - zero[i])), out = unit(e.point(0, 1, 0).map((x, i) => x - zero[i])); if (b - a < 0.2) continue;
    for (const row of [0, 1]) for (let i = Math.floor(a / CELL); i * CELL < b; i++) { const R = random(hash(line, i, row)), s = (i + 0.5 * row + 0.6 * R()) * CELL, heap = 0.5 + 0.5 * Math.sin(s * 1.1 + line % 6) * Math.cos(s * 0.43 + 2); if (s < a || s > b || (row === 0 && R() > 0.35 + 0.75 * heap)) continue;
      const room = e.drop(s), l = Math.min(0.34 + 0.16 * R(), 0.16 + room), lean = (R() - 0.5) * 1.1, down = unit([side[0] * lean, -1, side[2] * lean]), y = row ? e.lip + e.t * (0.5 + 0.2 * R()) : e.lip + 0.12 - Math.min(0.2, room * 0.2) * heap * R(); if (room < 0.15) continue;
      leaf(B, e.point(s, row ? 0.15 : 0.05, y), down, out, l, l * (0.62 + 0.16 * R()), { lift: row ? 0.16 : 0.26, curl: 0.25 + 0.4 * R(), N: 3, colour: DRIFT[(R() * DRIFT.length) | 0] }); } }
  return B.geometry();
}
// a round stone, half sunk in the wall
function stones(blocks) {
  const B = new Bits(), CELL = 0.8, spots = wallSpots(blocks, { cell: CELL, room: 0.3, seed: 3 }), share = Math.min(1, 330 / Math.max(1, spots.length));
  const shades = [[1, 1, 1], [0.86, 0.87, 0.93], [1.12, 1.08, 1.02], [0.94, 0.9, 0.9]];
  for (const { p, n, side, up, down, R, fits } of spots) { const crowd = R(), big = R(); if (crowd > 0.9 || R() > share) continue; let r = Math.min(0.17 + 0.32 * big * big, (up - 0.05) * 0.85, (down - 0.06) * 0.9); while (r > 0.12 && !fits(r * 1.05, r)) r *= 0.85; const flat = 0.62 + 0.25 * R(), turn = (R() - 0.5) * 0.5, deep = 0.1 + 0.08 * R(); if (r < 0.12) continue; const c = shades[(R() * 4) | 0], bump = R() * 6.28, M = 9, rows = [];
    const dir = [0, 1, 2].map((i) => side[i] * Math.cos(turn) + (i === 1 ? Math.sin(turn) : 0)), rise = [0, 1, 2].map((i) => -side[i] * Math.sin(turn) + (i === 1 ? Math.cos(turn) : 0));
    for (const [q, h] of [[0.98, -0.26 / deep], [1, 0.2], [0.72, 0.8], [0, 1.04]]) rows.push(Array.from({ length: M }, (_, k) => { const g = k / M * 6.2832, w = q * r * (1 + 0.09 * Math.sin(2 * g + bump) + 0.05 * Math.sin(3 * g)), sq = Math.pow(Math.abs(Math.cos(g)), 0.85) * Math.sign(Math.cos(g)), sr = Math.pow(Math.abs(Math.sin(g)), 0.85) * Math.sign(Math.sin(g)); return along(p, [dir, w * sq], [rise, w * flat * sr], [n, deep * h]); }));
    B.grid(rows, (i, k) => { const s = 0.74 + 0.26 * smooth(i / 2) - 0.1 * (Math.sin(k / M * 6.2832) < -0.3 ? 1 : 0); return c.map((x) => x * s); }, n, true); }
  return B.geometry();
}
// on top: a toadstool, or a leaf that has just come down
const RED = [0.86, 0.2, 0.13], CREAM = [1, 0.9, 0.74];
function bits(B, spot) { const first = B.idx.length; standing(B, spot); facing(B, first); }
function standing(B, { p, n, R }) {
  const [u, v] = across(n), put = (q, m, c) => { B.pos.push(...q); B.nor.push(...unit(m)); B.col.push(...c); return B.pos.length / 3 - 1; };
  if (R() < 0.3) { const count = R() < 0.4 ? 2 : 1, a0 = R() * 6.28; for (let j = 0; j < count; j++) { const sz = (j ? 0.62 : 1) * (0.8 + 0.35 * R()), foot = along(p, [u, j * 0.2 * Math.cos(a0)], [v, j * 0.2 * Math.sin(a0)], [n, -0.02]), M = 8, rings = [[0.055, 0, CREAM], [0.045, 0.17, CREAM], [0.16, 0.15, [0.8, 0.62, 0.5]], [0.175, 0.19, RED], [0.13, 0.275, RED], [0.05, 0.315, RED]], id = rings.map(([r, h, c], i) => Array.from({ length: M }, (_, k) => { const g = k / M * 6.2832, d = u.map((x, q) => x * Math.cos(g) + v[q] * Math.sin(g)); return put(along(foot, [d, r * sz], [n, h * sz]), along([0, 0, 0], [d, i === 2 ? 0.4 : 1], [n, [0, 0, -1, 0.35, 1.3, 3][i]]), c); }));
      for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < M; k++) { const l = (k + 1) % M; B.idx.push(id[i][k], id[i][l], id[i + 1][k], id[i][l], id[i + 1][l], id[i + 1][k]); } const top = put(along(foot, [n, 0.32 * sz]), n, RED); for (let k = 0; k < M; k++) B.idx.push(id[5][k], id[5][(k + 1) % M], top);
      for (let k = 0; k < 5; k++) { const g = k * 1.2566 + a0, d = u.map((x, q) => x * Math.cos(g) + v[q] * Math.sin(g)), t = u.map((x, q) => -x * Math.sin(g) + v[q] * Math.cos(g)), m = unit(along([0, 0, 0], [d, 0.75], [n, 1])), w = cross3(m, t), c = along(foot, [d, 0.125 * sz], [n, 0.285 * sz], [m, 0.006]), s = 0.03 * sz, q = [0, 1, 2, 3, 4].map((x) => put(along(c, [t, s * Math.cos(x * 1.2566)], [w, s * Math.sin(x * 1.2566)]), m, CREAM)); B.idx.push(q[0], q[1], q[2], q[0], q[2], q[3], q[0], q[3], q[4]); } } return; }
  for (let j = 0; j < 1 + (R() * 2 | 0); j++) { const g = R() * 6.283, d = u.map((x, q) => x * Math.cos(g) + v[q] * Math.sin(g)), s = cross3(n, d), l = 0.4 + 0.12 * R(), w = l * 0.66, c = HUES[(R() * HUES.length) | 0], at = (t, x, h) => along(p, [d, (t - 0.5) * l + j * 0.3], [s, x * w / 2], [n, 0.03 + h * l]), T = [[0, 0.12, 0.2], [0.33, 1, 0.05], [0.7, 0.72, 0.1], [1, 0, 0.3]], id = T.map(([t, x, h]) => [put(at(t, -x, h + 0.1 * x), along(n, [s, 0.4]), c), put(at(t, 0, h), n, c.map((q) => Math.min(1.2, q * 1.12))), put(at(t, x, h + 0.1 * x), along(n, [s, -0.4]), c)]); for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) B.idx.push(id[i][k], id[i + 1][k], id[i][k + 1], id[i][k + 1], id[i + 1][k], id[i + 1][k + 1]); }
}
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const bitMat = () => loose('bits', () => { const m = terrainMaterial({ color: 0xffffff, blades: true }); m.side = THREE.DoubleSide; return m; });
export default {
  id: 'forestAutumn', label: 'Forest C: Autumn', words: { cover: 'Leaves', earth: 'Earth' }, vary: { label: 'Leaves', v2: { label: 'Golden' }, v1: { label: 'Crimson', design: { cover: CRIMSON }, cover: { paint: drift(REDS, '#b23c30', 'rgba(110,26,34,0.2)'), tint: { warm: [1.08, 1.12, 0.98], cool: [0.9, 0.84, 0.94] } } } },
  design: { cover: GOLD, earth: { v1: PLUM, v2: SOIL } }, lipShade: 0.68, sideTop: 1.05, sideBottom: 0.78,
  cover: { paint: drift(TONES, '#d97f2e', 'rgba(170,82,30,0.2)'), patch: PATCH, tint: { warm: [1.05, 1.1, 1.05], cool: [0.98, 0.8, 0.82], soft: [0.15, 0.85] } },
  sides: { tint: { warm: [1.04, 1, 0.97], cool: [0.9, 0.87, 0.9], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: 0x2c1a1c, v1: { paint: () => pressed(), plain: () => pressed(true) }, v2: { paint: soil, plain: () => canvas(8, 8, (g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 8, 8); }), layers: [[99, 0, SOIL]] } },
  blades: { density: 0.075, max: 150, draw: bits, material: bitMat },
  dress({ stretches, blocks, mode, shift }) { const out = [], add = (g, m) => { if (!g) return; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = o.userData.sunk = true; out.push(o); }; add(spill(freeEdges(stretches, blocks)), leafMat(shift.cover, mode === 'v1' ? '#d6543c' : GOLD)); if (mode === 'v2') add(stones(blocks), stoneMat()); return out; },
};
