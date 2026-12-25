// Desert, dried lake bed: the last water went long ago and the mud broke into plates.
//   clay   pale plates that dried and curled up at their rims, over soft brown bands of silt. At the edges plates have come loose.
//   salt   a white crust of salt, pushed up into low ridges round wide flat cells, over rosy clay with salt between its beds.
import { blend, cells, colour, edgeSpots, flatPaint, frame, newBatch, batchMesh, mix, overlay, picture, plainMaterial, put, rgb, smooth, soft, standing, TAU, template, turned, warm, hash } from './desertKit.js';
import { rng } from '../terrainPaint.js';

const CLAY = '#efcd9b', SALT = '#f7efe4';
// ---- the ground ----
function plates() { // 8 m of it: ten plates by ten
  const at = cells(10, 10, 41, 0.72), bend = soft(24, 24, 42), bend2 = soft(24, 24, 43), grain = soft(200, 200, 44), blot = soft(20, 20, 45), R = rng(46), tone = Array.from({ length: 100 }, () => R()), lean = Array.from({ length: 100 }, () => R() * TAU);
  const base = rgb(CLAY), light = rgb('#ffebc4'), shade = rgb('#d6a570'), gap = rgb('#8f5c33');
  return picture(1024, 1024, (u, v) => { const c = at(u + (bend(u, v) - 0.5) * 0.02, v + (bend2(u, v) - 0.5) * 0.02), e = c.edge * 0.8; // metres to the border
    let col = blend(base, tone[c.id] > 0.5 ? light : shade, Math.abs(tone[c.id] - 0.5) * 0.55 + (blot(u, v) - 0.5) * 0.12 + 0.03);
    const l = Math.hypot(c.x, c.y) || 1, side = (c.x * Math.cos(lean[c.id] * 0.15 - 0.9) + c.y * Math.sin(lean[c.id] * 0.15 - 0.9)) / l; // the dish: one flank lit, one in shade
    const rim = smooth(0.24, 0.07, e); col = blend(col, side > 0 ? light : shade, Math.abs(side) * 0.5 * smooth(0.34, 0.12, e));
    col = blend(col, light, rim * 0.62); const w = 0.028 + 0.02 * tone[(c.id * 7) % 100]; col = blend(gap, col, smooth(w * 0.55, w * 1.25, e)); const k = 1 + (grain(u, v) - 0.5) * 0.05; return col.map((x) => Math.min(255, x * k)); });
}
function crust() { // 10 m: wide cells inside soft, raised, broken ridges
  const at = cells(8, 8, 51, 0.55), bend = soft(22, 22, 52), bend2 = soft(22, 22, 53), grain = soft(220, 220, 54), blot = soft(18, 18, 55), lump = soft(46, 46, 56), R = rng(57), tone = Array.from({ length: 64 }, R);
  const base = rgb(SALT), white = rgb('#ffffff'), shade = rgb('#dcc6bb'), pool = rgb('#f4dfd2'), brine = rgb('#b9e6dc');
  const h = (u, v) => { const c = at(u + (bend(u, v) - 0.5) * 0.026, v + (bend2(u, v) - 0.5) * 0.026); return [smooth(0.2, 0.02, c.edge * 1.25) * (0.72 + 0.56 * lump(u, v)), c]; };
  return picture(1024, 1024, (u, v) => { const [a, c] = h(u, v), b = h(u + 0.004, v + 0.005)[0], slope = b - a; // light from the upper left
    let col = blend(base, pool, tone[c.id] * 0.7 + (blot(u, v) - 0.5) * 0.4 > 0 ? Math.min(1, tone[c.id] * 0.7 + (blot(u, v) - 0.5) * 0.4) : 0); if (tone[c.id] > 0.78) col = blend(col, brine, 0.8 * smooth(0.1, 0.24, c.edge * 1.25 + (blot(u, v) - 0.5) * 0.08)); col = blend(col, white, a * 0.85); col = slope < 0 ? blend(col, shade, Math.min(0.95, -slope * 3.2)) : blend(col, white, Math.min(1, slope * 3)); const k = 1 + (grain(u, v) - 0.5) * 0.03; return col.map((x) => Math.min(255, x * k)); });
}
// ---- the silt under it: beds as the water laid them, thin and thick, each with a soft lower edge. 4 m wide, 8 m high ----
function silt(tones, line, crumbs, seed) {
  const R = rng(seed), beds = []; let y = 0; while (y < 0.97) { const h = (R() < 0.35 ? 0.16 + 0.12 * R() : 0.42 + 0.6 * R()) / 8; beds.push({ y, h, c: rgb(tones[Math.floor(R() * tones.length)]), k: 0.4 + 0.6 * R() }); y += h; } beds.forEach((b) => { b.y /= y; b.h /= y; });
  for (let i = 1; i < beds.length; i++) if (beds[i].c.join() === beds[i - 1].c.join()) beds[i].c = rgb(tones[(tones.indexOf(tones.find((t) => rgb(t).join() === beds[i].c.join())) + 1) % tones.length]);
  const wave = soft(3, 5, seed + 1), fine = soft(9, 40, seed + 2), grain = soft(140, 280, seed + 3), blot = soft(6, 12, seed + 4), L = rgb(line);
  return () => picture(512, 1024, (u, v0) => { const v = (((v0 + (wave(u, v0) - 0.5) * 0.02 + (fine(u, v0) - 0.5) * 0.0035) % 1) + 1) % 1, i = Math.max(0, beds.findIndex((b) => v < b.y + b.h)), b = beds[i], t = (v - b.y) / b.h, m = t * b.h * 8; // m: metres below the bed's top
    let col = blend(b.c, L, (1 - smooth(0, 0.05, m)) * 0.5 * b.k + smooth(0.55, 1, t) * 0.18 + (blot(u, v) - 0.5) * 0.12 + 0.02); const k = 1 + 0.045 * smooth(0.03, 0.09, m) * (1 - smooth(0.09, 0.22, m)) + (grain(u, v) - 0.5) * 0.05; if (crumbs) { const s = smooth(0.62, 0.72, fine(u * 1, v * 1)) * smooth(0.3, 0.6, b.k) * (1 - smooth(0, 0.14, m)); col = blend(col, [255, 250, 243], s); } return col.map((x) => Math.min(255, Math.max(0, x * k))); });
}
// ---- loose plates ----
const plateShape = (key, thick, curl) => template('plate' + key + thick + curl, () => { const R = rng(hash(key, 3)), n = 5 + key % 3, cuts = Array.from({ length: n }, (_, i) => [(i + (R() - 0.5) * 0.5) / n * TAU, 0.8 + 0.2 * R()]);
  const shape = (a) => { let r = 1.12; for (const [t, d] of cuts) { const c = Math.cos(a - t); if (c > 0.2) r = Math.min(r, d / c); } return r; }, up = (r) => curl * r ** 3.2;
  return turned([[0, -thick], [0.5, up(0.5) - thick], [0.9, up(0.9) - thick * 0.8], [1, up(1) - thick * 0.25, 1], [0.97, up(0.97) + thick * 0.18, 1], [0.72, up(0.72)], [0.4, up(0.4)], [0, 0]], 21, { shape }); });
function loosePlates({ runs }) { // the outermost plates: they reach past the edge and turn their rims up
  const B = newBatch(), top = colour('#f6d8a8'), rim = colour('#fff0cc'), side = colour('#cfa06b'), under = colour('#9c6b40');
  for (const { p, out, along, R, run } of edgeSpots(runs, { every: 0.92, jitter: 0.13, chance: 0.9, ends: 0.16, kinds: ['free'], max: 110 })) { if (run.drop < 0.25) continue;
    const r = 0.45 + 0.1 * R(), curl = R() < 0.4 ? 0.34 : 0.2, tip = -0.02 - 0.1 * R(), q = p.map((x, i) => x - out[i] * (r - 0.06 - 0.12 * R())); q[1] += 0.015 + 0.02 * R();
    const n = [out[0] * Math.sin(tip), Math.cos(tip), out[2] * Math.sin(tip)], up = (l) => curl * l ** 3.2;
    put(B, plateShape(Math.floor(R() * 8), 0.24, curl), standing(q, n, r, R() * TAU), (x, y, z) => { const l = Math.hypot(x, z); return y < up(l) - 0.14 ? under : y < up(l) - 0.02 ? side : l > 0.75 ? rim : top; }); }
  return batchMesh(B);
}
// ---- salt: blocky little crystals in clusters where a wall meets the ground and along the lip ----
const crystal = () => template('saltcube', () => turned([[0, -0.5], [0.66, -0.5, 1], [0.7, -0.42], [0.7, 0.42], [0.62, 0.5, 1], [0, 0.5]], 4));
function crystals({ runs }) {
  const B = newBatch(), a = colour('#ffffff'), b = colour('#f3dcd6');
  for (const { p, out, R, run } of edgeSpots(runs, { every: 2.6, jitter: 0.4, chance: 0.6, ends: 0.35, kinds: ['free', 'wall'], max: 60 })) { const wall = run.kind === 'wall', n = 3 + Math.floor(R() * 4), side = [out[2], 0, out[0]];
    for (let i = 0; i < n; i++) { const s = (i ? 0.13 + 0.13 * R() : 0.3 + 0.12 * R()), d = i ? 0.2 + 0.24 * R() : 0, w = (i % 2 ? 1 : -1) * d * 1.2, q = [0, 1, 2].map((k) => p[k] - out[k] * ((wall ? 0.17 + 0.1 : 0.24) + (i ? 0.16 * R() : 0)) + side[k] * w); q[1] += s * 0.25;
      const lean = (R() - 0.5) * 0.7; put(B, crystal(), standing(q, [0, 1, 0], [s, s * (0.9 + 0.5 * R()), s], R() * TAU, lean), (x, y) => (y > 0 ? a : b)); } }
  return batchMesh(B);
}
const shape = { overhang: 0.13, capT: 0.3, capR: 0.4, capBevel: 0.09, bodyR: 0.3, bodyBevel: 0.16 };
const jag = (k, d) => (p, q) => { const f = (x) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2, a = f(p * 0.61 + 0.13) * 0.6 + f(p * 1.37 + 0.4) * 0.4, b = f(q * 0.57 + 0.31) * 0.6 + f(q * 1.29 + 0.77) * 0.4; return d * (a + b) * 0.5; };
const same = (paint, layers, material) => ({ v1: { paint, plain: null, material }, v2: { paint, layers, material } });
const clay = silt(['#e2cfa2', '#cdbf94', '#f0dfb8', '#dcc08c', '#bfb78f'], '#97845a', false, 71), rose = silt(['#f3d9c8', '#fae9dc', '#e6c3b4', '#d9c6cf'], '#b98f86', true, 81);
export default [
  { id: 'desert_lake_clay', label: 'Desert: dried lake, clay', words: { cover: 'Clay', earth: 'Silt' }, design: { cover: CLAY, earth: { v1: '#e2cfa2', v2: '#e2cfa2' } }, shape,
    lipShade: 0.66, sideTop: 1.05, sideBottom: 0.86,
    cover: { paint: flatPaint(CLAY), patch: 7, tint: { warm: [1.04, 1, 0.94], cool: [0.95, 0.94, 0.95], soft: [0.2, 0.8] }, material: { paint: overlay('plates', plates, 8, CLAY, 'ground', 0.86), finish: warm(0.9) }, outline: jag(1, 0.12) },
    sides: { tint: { warm: [1.03, 1, 0.96], cool: [0.95, 0.92, 0.9], freq: [1 / 7, 1 / 2, 1 / 7] }, glow: '#443a22', material: { finish: warm(0.9) }, ...same(flatPaint('#e2cfa2'), [[40, 0, '#ffffff']], { paint: overlay('silt', clay, 4, '#e2cfa2', 'wall', 1, 2) }) },
    blades: false, dress: loosePlates },
  { id: 'desert_lake_salt', label: 'Desert: dried lake, salt', words: { cover: 'Salt', earth: 'Clay' }, design: { cover: SALT, earth: { v1: '#f3d9c8', v2: '#f3d9c8' } }, shape: { ...shape, capT: 0.36, capBevel: 0.15, overhang: 0.15 },
    lipShade: 0.84, sideTop: 1.05, sideBottom: 0.88,
    cover: { paint: flatPaint(SALT), patch: 8, tint: { warm: [1.02, 1, 0.97], cool: [0.97, 0.96, 0.98], soft: [0.2, 0.8] }, material: { paint: overlay('crust', crust, 10, SALT, 'ground', 0.98), finish: warm(0.9) } },
    sides: { tint: { warm: [1.03, 1, 0.96], cool: [0.96, 0.93, 0.92], freq: [1 / 7, 1 / 2, 1 / 7] }, glow: '#50342a', material: { finish: warm(0.9) }, ...same(flatPaint('#f3d9c8'), [[40, 0, '#ffffff']], { paint: overlay('rose', rose, 4, '#f3d9c8', 'wall', 1, 2) }) },
    blades: false, dress: crystals },
];
