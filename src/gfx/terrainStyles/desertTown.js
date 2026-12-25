// Desert town: walls people built from the desert's own mud, baked by the sun and mended many times.
//   plaster  smooth cream plaster that has fallen off in places and shows the bricks. Beam ends under the edge, and now and then a small arched window with blue shutters.
//   brick    bare mud bricks with soft corners. Under the edge a row of bricks sticks out, and here and there one has slipped.
import * as THREE from 'three';
import { archPoints, batchMesh, blend, colour, edgeSpots, flatPaint, frame, hash, mix, newBatch, wallFor, overlay, picture, put, rgb, slab, smooth, soft, standing, template, turned, wallSpots, warm } from './desertKit.js';
import { rng } from '../terrainPaint.js';

const PLASTER = '#fff0d4', BRICK = '#e0ac72', FLOOR = '#f1d7a4', TILE = '#ecc48a';
// ---- bricks: size in metres of the picture, courses, bricks to a course. -> at(u, v) = { id, e (metres to the brick's rounded rim), x, y (-1..1 in the brick) }
function courses(wide, tall, rows, cols, seed, shift = 0.5) {
  const R = rng(seed), H = tall / rows, W = wide / cols, wob = Array.from({ length: rows * cols }, () => [R() - 0.5, R() - 0.5, R(), R()]), wx = soft(14, 14, seed + 1), wy = soft(14, 14, seed + 2);
  return (u, v) => { const Y = ((v * tall + (wy(u, v) - 0.5) * 0.05) / H % rows + rows) % rows, j = Math.floor(Y), X = ((u * wide + (wx(u, v) - 0.5) * 0.05) / W + (j % 2 ? shift : 0) + cols) % cols, i = Math.floor(X), w = wob[i + cols * j], x = X - i - 0.5, y = Y - j - 0.5;
    const hx = W / 2 - 0.022 + w[0] * 0.012, hy = H / 2 - 0.02 + w[1] * 0.012, r = Math.min(hx, hy) * 0.45, dx = Math.abs(x * W + w[1] * 0.012) - hx + r, dy = Math.abs(y * H + w[0] * 0.01) - hy + r; return { id: i + cols * j, k: w[2], q: w[3], e: r - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(0, Math.max(dx, dy)), x: x * 2, y: y * 2 }; };
}
const B1 = rgb('#eabb80'), B2 = rgb('#d59b60'), B3 = rgb('#f3cf97'), MORTAR = rgb('#b98350'), LIT = rgb('#ffe3b0');
const brickColour = (c, grain) => { let col = blend(c.k < 0.5 ? B1 : c.k < 0.8 ? B2 : B3, B1, c.q * 0.7); col = blend(col, c.y < 0 ? LIT : MORTAR, 0.42 * smooth(0.06, 0.0, c.e) * Math.min(1, Math.abs(c.y) * 1.3)); return blend(MORTAR, col, smooth(-0.004, 0.012, c.e)).map((x) => x * grain); };
function bricks() { const at = courses(8, 4, 13, 14, 101), grain = soft(300, 150, 104), blot = soft(20, 10, 105); return picture(1024, 512, (u, v) => brickColour(at(u, v), 1 + (grain(u, v) - 0.5) * 0.07 + (blot(u, v) - 0.5) * 0.06)); }
function plaster() { // 8 m by 8 m
  const at = courses(8, 8, 26, 14, 111), a = soft(5, 6, 112), b = soft(14, 16, 113), c = soft(44, 44, 114), broad = soft(6, 5, 115), stroke = soft(22, 44, 116), grain = soft(260, 260, 117), base = rgb(PLASTER), light = rgb('#fffaec'), shade = rgb('#efd2a3'), rim = rgb('#a9713f');
  const f = (u, v) => a(u, v) * 0.66 + b(u, v) * 0.26 + c(u, v) * 0.08, T = 0.665; // over T the plaster is gone
  return picture(1024, 1024, (u, v) => { const h = f(u, v), up = f(u, v - 0.009), dn = f(u, v + 0.006), g = 1 + (grain(u, v) - 0.5) * 0.04;
    if (h > T) { let col = brickColour(at(u, v), g); col = blend(col, rim, 0.55 * (up < T ? 1 : 0) * smooth(T + 0.03, T, h)); return col; }
    let col = blend(base, broad(u, v) > 0.5 ? light : shade, Math.abs(broad(u, v) - 0.5) * 0.7 + (stroke(u, v) - 0.5) * 0.1 + 0.02); col = blend(col, light, smooth(T - 0.035, T - 0.004, h) * 0.85); if (dn > T) col = blend(col, light, 0.5); return col.map((x) => Math.min(255, x * g)); });
}
// ---- floors ----
function flags() { // 8 m: big worn paving stones, with sand blown over them
  const at = courses(8, 8, 9, 7, 121, 0.37), a = soft(5, 5, 122), b = soft(15, 15, 123), grain = soft(230, 230, 124), base = rgb(FLOOR), s1 = rgb('#fbe9c4'), s2 = rgb('#e3c08a'), gap = rgb('#c1935c'), lit = rgb('#fff6da');
  return picture(1024, 1024, (u, v) => { const c = at(u, v), sand = smooth(0.47, 0.62, a(u, v) * 0.72 + b(u, v) * 0.28), g = 1 + (grain(u, v) - 0.5) * 0.05; let col = blend(base, c.k > 0.5 ? s1 : s2, Math.abs(c.k - 0.5) * 0.9); col = blend(col, c.x + c.y < 0 ? lit : gap, 0.3 * smooth(0.09, 0.01, c.e)); col = blend(gap, col, smooth(-0.012, 0.012, c.e)); return blend(col, base, sand * 0.93).map((x) => Math.min(255, x * g)); });
}
function tiles() { // 6 m: small square clay tiles, a few of them glazed blue
  const at = courses(6, 6, 12, 12, 131, 0), a = soft(5, 5, 132), b = soft(16, 16, 133), grain = soft(200, 200, 134), base = rgb(TILE), t1 = rgb('#f8daa8'), t2 = rgb('#dba768'), gap = rgb('#b27d48'), lit = rgb('#fff0cc'), blue = rgb('#55b9ae'), sandy = rgb('#f3d49b');
  return picture(1024, 1024, (u, v) => { const c = at(u, v), sand = smooth(0.52, 0.66, a(u, v) * 0.7 + b(u, v) * 0.3), g = 1 + (grain(u, v) - 0.5) * 0.05, i = c.id % 12, j = Math.floor(c.id / 12); let col = blend(base, c.k > 0.5 ? t1 : t2, Math.abs(c.k - 0.5) * 1.1); if (i % 4 === 1 && j % 4 === 2) col = blend(blue, lit, 0.12); col = blend(col, c.x + c.y < 0 ? lit : gap, 0.34 * smooth(0.07, 0.01, c.e)); col = blend(gap, col, smooth(-0.01, 0.01, c.e)); return blend(col, sandy, sand * 0.85).map((x) => Math.min(255, x * g)); });
}
// ---- what is built into them ----
const OVER = 0.15;
const beam = () => template('beam', () => turned([[0, -0.2], [0.86, -0.2], [0.94, 0.86], [0.9, 0.96], [0.8, 1, 1], [0, 1]], 9));
function beams({ runs, blocks }) {
  const B = newBatch(), wood = colour('#b57a47'), dark = colour('#8d5a33'), cut = colour('#e2b276'), frameC = colour('#fff3d9'), hole = colour('#5e3d2b'), blue = colour('#3fa9a4'), deep = colour('#2c8787');
  for (const { p, out, R, run } of edgeSpots(runs, { every: 1.05, jitter: 0.07, ends: 0.3, max: 120 })) { if (run.drop < 1.1) continue; const r = 0.11 + 0.025 * R(), l = 0.27 + 0.1 * R(), q = p.map((x, i) => x - out[i] * OVER); q[1] = run.lip - 0.3; put(B, beam(), standing(q, out, [r, l, r], R() * 6), (x, y, z) => (y > 0.93 ? (Math.hypot(x, z) < 0.5 ? cut : wood) : y > 0.2 ? wood : dark)); }
  for (const { p, u, R, r } of wallSpots(blocks, { cell: [2.9, 2.9], chance: 0.7, r: [0.55, 0.72], top: 0.95, foot: 0.45, max: 16 })) { const k = r / 0.66, at = (x, y, z, turn = 0) => frame(p.map((c, i) => c + u[i] * x * k + (i === 1 ? y * k : 0)), u, [0, 1, 0], [k, k, 1], turn).premultiply(shift(z, u));
    put(B, slab('win1', archPoints(0.4, 0.6), 0.07, 0.03), at(0, 0, 0), frameC); put(B, slab('win2', archPoints(0.28, 0.46), 0.082, 0.004), at(0, 0.01, 0), hole); put(B, slab('sill', [[-0.48, -0.66], [0.48, -0.66], [0.48, -0.54], [-0.48, -0.54]], 0.15, 0.025), at(0, 0, 0), frameC);
    const open = R() < 0.5; for (const s of [-1, 1]) { put(B, slab('shut', [[-0.125, -0.44], [0.125, -0.44], [0.125, 0.2], [-0.125, 0.2]], 0.045, 0.014), at(s * (open ? 0.42 : 0.14), 0, 0.07), blue); for (const y of [-0.27, 0.03]) put(B, slab('bar', [[-0.1, -0.035], [0.1, -0.035], [0.1, 0.035], [-0.1, 0.035]], 0.02, 0.008), at(s * (open ? 0.42 : 0.14), y, 0.115), deep); } }
  return batchMesh(B);
}
const shift = (z, u) => new THREE.Matrix4().makeTranslation(-u[2] * z, 0, u[0] * z); // out of the wall whose level direction is u
const brickBody = () => template('brick', () => turned([[0, -0.5], [0.62, -0.5], [0.7, -0.42], [0.7, 0.4], [0.62, 0.5], [0, 0.5]], 16, { shape: (a) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return 1 / (c ** 7 + s ** 7) ** (1 / 7); } }));
function toothed({ runs, blocks, shift: own }) { // bricks: a course of them set on edge under the lip, and a few that have slipped out of the wall
  const B = newBatch(), tones = ['#eabb80', '#d59b60', '#f3cf97', '#e2ad70'].map((c) => colour(c, 1, own.earth));
  const one = (p, u, n, w, h, d, turn, c) => put(B, brickBody(), standing(p, n, 1, 0).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeScale(w / 1.4, d, h / 1.4)), c);
  for (const { p, out, R, run } of edgeSpots(runs, { every: 0.42, jitter: 0.03, ends: 0.16, max: 260 })) { if (run.drop < 0.9) continue; const q = p.map((x, i) => x - out[i] * OVER); q[1] = run.lip - 0.13; one(q, null, out, 0.24, 0.24, 0.24 + 0.03 * R(), (R() - 0.5) * 0.08, tones[Math.floor(R() * 4)]); }
  for (const { p, n, R } of wallSpots(blocks, { cell: [1.7, 1.2], chance: 0.5, r: [0.26, 0.3], top: 0.6, foot: 0.05, max: 40 })) one(p, null, n, 0.5, 0.26, 0.16 + 0.1 * R(), (R() - 0.5) * 0.22, tones[Math.floor(R() * 4)]);
  return batchMesh(B);
}
export default {
  id: 'desert_town', label: 'Desert: town', words: { cover: 'Floor', earth: 'Walls' }, design: { cover: FLOOR, earth: { v1: PLASTER, v2: PLASTER } },
  shape: { overhang: OVER, capT: 0.38, capR: 0.36, capBevel: 0.16, bodyR: 0.3, bodyBevel: 0.14 }, lipShade: 0.78, sideTop: 1.05, sideBottom: 0.87, blades: false, curved: {},
  cover: { paint: flatPaint(FLOOR), patch: 7, tint: { warm: [1.03, 1, 0.95], cool: [0.96, 0.95, 0.96], soft: [0.2, 0.8] }, material: { finish: warm(0.9) } },
  sides: { tint: { warm: [1.03, 1, 0.96], cool: [0.96, 0.93, 0.91], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: '#554230', material: { finish: warm(0.9) } },
  vary: { label: 'Walls',
    v2: { label: 'Plastered', cover: { material: { paint: overlay('flags', flags, 8, FLOOR, 'ground', 1.03) } }, sides: wallFor('v2', PLASTER, overlay('plaster', plaster, 8, PLASTER, 'wall')), dress: beams },
    v1: { label: 'Bare brick', design: { cover: TILE, earth: { v1: BRICK, v2: BRICK } }, shape: { capT: 0.3, capBevel: 0.1, capR: 0.2, bodyR: 0.18, bodyBevel: 0.1 }, cover: { paint: flatPaint(TILE), material: { paint: overlay('tiles', tiles, 6, TILE, 'ground', 1.02) } }, sides: wallFor('v1', BRICK, overlay('bricks', bricks, 8, BRICK, 'wall', 1, 0.5)), dress: toothed } },
};
