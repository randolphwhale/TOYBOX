// Desert, fossil cliffs: long ago this was the bottom of a sea.
//   shells  white chalk with great coiled ammonites, fans and sea urchins standing half out of the wall, and small ones lying on the ground.
//   bones   golden sandstone with the bones of friendly old giants in it: rib cages, skulls and leg bones. Their tracks cross the ground.
import * as THREE from 'three';
import { batchMesh, blend, clamp, colour, edgeSpots, flatPaint, frame, mix, newBatch, wallFor, overlay, picture, put, rgb, slab, smooth, soft, standing, TAU, template, tube, turned, wallSpots, warm } from './desertKit.js';
import { rng } from '../terrainPaint.js';

const CHALK = '#fff8e8', DUST = '#f8e6bf', GOLD = '#f0c88f', SAND = '#f7d797';
// ---- the walls: soft level beds with worn, wandering borders and small pits, 8 m by 8 m ----
function beds(base, light, shade, line, seed, specks) {
  return () => { const R = rng(seed), rows = []; let y = 0; while (y < 0.96) { const h = (0.5 + 1.1 * R()) / 8; rows.push({ y, h, t: R(), k: 0.35 + 0.65 * R() }); y += h; } rows.forEach((b) => { b.y /= y; b.h /= y; });
    const wave = soft(5, 6, seed + 1), fine = soft(26, 30, seed + 2), blot = soft(9, 12, seed + 3), pits = soft(52, 74, seed + 4), here = soft(6, 6, seed + 5), grain = soft(250, 250, seed + 6), [b0, l0, s0, n0] = [base, light, shade, line].map(rgb);
    return picture(1024, 1024, (u, v0) => { const v = (v0 + (wave(u, v0) - 0.5) * 0.045 + (fine(u, v0) - 0.5) * 0.008 + 1) % 1, b = rows.find((q) => v < q.y + q.h) || rows[0], m = (v - b.y) * 8, up = (b.y + b.h - v) * 8, t = (b.t - 0.5) * 0.7 + (blot(u, v0) - 0.5) * 0.5;
      let col = blend(b0, t > 0 ? l0 : s0, Math.min(1, Math.abs(t))); const on = b.k * smooth(0.3, 0.5, here(u, v)); col = blend(col, n0, 0.42 * on * smooth(0.075, 0, m)); col = blend(col, l0, 0.65 * on * smooth(0.09, 0.02, up)); // each bed's rounded shoulder catches the light and shades the one below
      if (specks === 2) { const p = pits(u, v0), q = pits(u, v0 - 0.0035); const w = smooth(0.8, 0.87, p) * smooth(0.45, 0.6, blot(u, v0)); col = blend(col, n0, w * 0.5); if (q > 0.84 && p < 0.84) col = blend(col, l0, 0.5); }
      const g = 1 + (grain(u, v0) - 0.5) * 0.045; return col.map((x) => Math.min(255, x * g)); }); };
}
// ---- the ground ----
const angle = (x, y) => Math.atan2(y, x);
function spiralAt(x, y) { const r = Math.hypot(x, y); if (r > 1) return 0; const a = angle(x, y), turn = Math.log(Math.max(r, 0.05)) / Math.log(2.1) - a / TAU, w = turn - Math.floor(turn), rib = 0.5 + 0.5 * Math.cos(a * 18); return smooth(0, 0.12, w) * smooth(1, 0.88, w) * (0.62 + 0.38 * rib) * smooth(1, 0.93, r); } // print of an ammonite, 0..1 high
function fanAt(x, y) { const X = x, Y = y + 0.85, r = Math.hypot(X, Y), a = Math.atan2(X, Y); if (Math.abs(a) > 0.95 || r > 1.6 + 0.05 * Math.cos(a * 17)) return 0; return (0.62 + 0.38 * Math.cos(a * 17)) * smooth(0.95, 0.82, Math.abs(a)) * smooth(1.66, 1.5, r) * (0.75 + 0.25 * Math.cos(r * 13)); }
function prints() { // 8 m of dusty chalk ground with the prints of shells in it
  const R = rng(203), list = []; for (let n = 0; n < 900 && list.length < 34; n++) { const s = { x: R(), y: R(), r: (list.length < 7 ? 0.42 + 0.16 * R() : 0.15 + 0.13 * R()) / 8, a: R() * TAU, fan: R() < 0.45 }; if (list.every((o) => Math.hypot((((s.x - o.x) % 1) + 1.5) % 1 - 0.5, (((s.y - o.y) % 1) + 1.5) % 1 - 0.5) > (s.r + o.r) * 1.35)) list.push(s); }
  const base = rgb(DUST), light = rgb('#fffaea'), shade = rgb('#d5ad76'), a = soft(7, 7, 204), b = soft(24, 24, 205), grain = soft(240, 240, 206);
  const high = (u, v) => { for (const s of list) { const x = (((u - s.x) % 1) + 1.5) % 1 - 0.5, y = (((v - s.y) % 1) + 1.5) % 1 - 0.5; if (x * x + y * y > s.r * s.r) continue; const c = Math.cos(s.a) / s.r, d = Math.sin(s.a) / s.r; return (s.fan ? fanAt : spiralAt)(x * c - y * d, x * d + y * c); } return 0; };
  return picture(1024, 1024, (u, v) => { const h = high(u, v), k = (high(u + 0.0016, v + 0.002) - high(u - 0.0016, v - 0.002)) * -0.75, t = (a(u, v) - 0.5) * 0.6 + (b(u, v) - 0.5) * 0.25; let col = blend(base, t > 0 ? light : shade, Math.abs(t) * 0.8); if (h > 0) col = blend(col, shade, 0.3); col = blend(col, k > 0 ? shade : light, Math.min(0.75, Math.abs(k))); const g = 1 + (grain(u, v) - 0.5) * 0.045; return col.map((x) => Math.min(255, x * g)); });
}
function tracks() { // 10 m of sand with the three-toed tracks of something big, walking
  const foot = (x, y) => { let d = Math.hypot(x, (y + 0.34) * 0.95) - 0.36; for (const a of [-0.62, 0, 0.62]) { const c = Math.cos(a), s = Math.sin(a), l = a ? 0.82 : 1, px = x * c - y * s, py = x * s + y * c, q = clamp((py + 0.25) / (l + 0.05)); d = Math.min(d, Math.hypot(px, py + 0.25 - q * (l + 0.05)) - mix(0.24, 0.1, q)); } return d; };
  const list = []; for (const [x0, y0, dir, n, r] of [[0, 0.16, 1, 5, 0.045], [0.63, 0, 0, 6, 0.036]]) for (let i = 0; i < n; i++) { const s = i / n, w = 0.05 * Math.sin(s * TAU), o = (i % 2 ? 1 : -1) * r * 0.75; list.push(dir ? { x: x0 + s, y: y0 + w + o, a: Math.PI / 2 + (i % 2 ? 0.14 : -0.14), r } : { x: x0 + w + o, y: y0 + s, a: (i % 2 ? 0.14 : -0.14), r }); }
  const base = rgb(SAND), light = rgb('#ffedc0'), shade = rgb('#d2985a'), a = soft(8, 8, 214), b = soft(28, 28, 215), grain = soft(280, 280, 216), near = (u, v) => { let d = 9; for (const s of list) { const x = (((u - s.x) % 1) + 1.5) % 1 - 0.5, y = (((v - s.y) % 1) + 1.5) % 1 - 0.5; if (x * x + y * y > 0.012) continue; const c = Math.cos(s.a) / s.r, q = Math.sin(s.a) / s.r; d = Math.min(d, foot(x * c - y * q, x * q + y * c)); } return d; };
  return picture(1024, 1024, (u, v) => { const d = near(u, v), t = (a(u, v) - 0.5) * 0.7 + (b(u, v) - 0.5) * 0.35; let col = blend(base, t > 0 ? light : shade, Math.abs(t) * 0.55); if (d < 0.5) { const lit = near(u + 0.0035, v + 0.0045) - near(u - 0.0035, v - 0.0045); col = blend(col, light, 0.7 * smooth(0.28, 0.05, d) * smooth(-0.06, 0.03, d)); col = blend(col, shade, 0.62 * smooth(0.05, -0.07, d)); if (d < 0.02 && lit < 0) col = blend(col, rgb('#a96f3b'), 0.5 * smooth(-0.16, 0, d)); } const g = 1 + (grain(u, v) - 0.5) * 0.05; return col.map((x) => Math.min(255, x * g)); });
}
// ---- fossils, about 1 m in radius each ----
const RIBS = 11; // ribs to a turn
// the middle is raised as far as the outer turn
const ammonite = () => template('ammonite', () => { const pts = [], turns = 2.6, n = Math.round(turns * RIBS * 2); for (let i = 0; i <= n; i++) { const a = i / n * turns * TAU, r = 0.045 * Math.exp(a * 0.168); pts.push([Math.cos(a) * r, Math.sin(a) * r, 0.24 * (1 - r)]); } const k = pts.map(([x, y]) => Math.hypot(x, y)); return tube(pts, (t) => k[Math.round(t * n)] * 0.36 * (Math.round(t * n) % 2 ? 1.07 : 0.93) + 0.012, { seg: 7, squash: 0.95 }); });
const boss = () => template('boss', () => turned([[0, -0.3], [0.62, -0.3], [0.6, 0.02], [0.3, 0.16], [0, 0.18]], 14)); // fills the middle
const fan = () => template('fanshell', () => turned([[0, -0.25], [0.98, -0.25], [1, 0], [0.86, 0.17], [0.62, 0.32], [0.32, 0.42], [0, 0.44]], 36, { bend: (x, y, z) => { const a = Math.atan2(x, z + 1), fold = y > 0.01 ? 1 + 0.17 * Math.cos(a * 15) : 1, w = Math.max(0.12, smooth(-1.05, 0.1, z)); return [x * w * 1.02, y * fold * (0.55 + 0.45 * smooth(-1, 0, z)), z + (z > 0 ? 0.05 * Math.cos(a * 15) * Math.hypot(x, z) : 0)]; } }));
const urchin = () => template('urchin', () => turned([[0, -0.25], [0.96, -0.25], [1, 0], [0.88, 0.22], [0.6, 0.4], [0.28, 0.48], [0, 0.5]], 30, { shape: (a) => 1 + 0.03 * Math.cos(a * 5) }));
const amber = ['#e0a35e', '#d98f63', '#c9a173', '#8fc0b2'], palest = colour('#fff6e0');
function shellAt(B, p, n, r, R, small = false) { const c = R() < 0.24 ? 3 : Math.floor(R() * 3), a = colour(amber[c]), b = colour(c === 3 ? '#c9e6da' : '#f6d5a0'), what = R(), turn = R() * TAU;
  if (what < (small ? 0.35 : 0.62)) { const m = standing(p, n, [r * (R() < 0.5 ? 1 : -1), r, r], turn); put(B, boss(), m, a); put(B, ammonite(), m.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)), (x, y, z) => (z > 0.24 * (1 - Math.hypot(x, y)) + 0.1 * Math.hypot(x, y) ? b : a)); }
  else if (what < 0.82) put(B, fan(), standing(p, n, r * 0.8, turn), (x, y, z) => (Math.cos(Math.atan2(x, z + 1) * 15) > 0.1 ? b : a));
  else put(B, urchin(), standing(p, n, r * 0.62, turn), (x, y, z) => { const q = Math.hypot(x, z), w = Math.abs(((Math.atan2(z, x) / TAU * 5 % 1) + 1) % 1 - 0.5) * 2; return q > 0.12 && q < 0.75 && w < 0.36 ? a : palest; }); }
function shells({ runs, blocks }) {
  const B = newBatch();
  for (const { p, n, R, r } of wallSpots(blocks, { cell: [1.9, 1.7], chance: 0.74, r: [0.24, 0.9], top: 0.6, foot: 0.1, max: 42 })) shellAt(B, p.map((x, i) => x - n[i] * 0.02), n, r, R);
  for (const { p, out, R } of edgeSpots(runs, { every: 2.1, jitter: 0.4, chance: 0.6, ends: 0.4, kinds: ['free', 'wall'], max: 40 })) { const r = 0.13 + 0.1 * R(); shellAt(B, p.map((x, i) => x - out[i] * (0.34 + 0.25 * R())), [0, 1, 0], r, R, true); }
  return batchMesh(B);
}
// ---- bones ----
const BONE = colour('#fff3d6'), BONE2 = colour('#ecd2a3'), HOLE = colour('#7d5233');
const bone = () => template('bone', () => turned([[0, -1.02], [0.17, -1], [0.27, -0.88], [0.25, -0.74], [0.125, -0.55], [0.1, 0], [0.125, 0.55], [0.25, 0.74], [0.27, 0.88], [0.17, 1], [0, 1.02]], 10, { bend: (x, y, z) => { const e = smooth(0.6, 0.85, Math.abs(y)); return [x * (1 + 0.55 * e), y - Math.sign(y) * 0.13 * e * smooth(0.18, 0, Math.abs(x)), z]; } }));
const rib = (i) => template('rib' + i, () => { const l = [0.62, 0.9, 1, 0.95, 0.76, 0.5][i], pts = Array.from({ length: 9 }, (_, k) => { const t = k / 8; return [-0.2 * Math.sin(t * 2.5) * l, -t * l * 1.05, 0.16 * Math.sin(t * Math.PI)]; }); return tube(pts, (t) => 0.062 * (1 - 0.45 * t), { seg: 7, up: [1, 0, 0] }); });
const vertebra = () => template('vertebra', () => turned([[0, -0.5], [0.42, -0.5], [0.5, -0.3], [0.4, 0], [0.5, 0.3], [0.42, 0.5], [0, 0.5]], 9));
const skull = () => slab('skull', [[-0.98, 0.1], [-0.92, 0.42], [-0.66, 0.62], [-0.32, 0.64], [-0.02, 0.5], [0.2, 0.34], [0.56, 0.3], [0.86, 0.22], [0.98, 0.04], [0.94, -0.12], [0.6, -0.16], [0.1, -0.14], [-0.3, -0.18], [-0.62, -0.34], [-0.88, -0.24]], 0.17, 0.06);
const jaw = () => slab('jaw', [[-0.74, -0.42], [-0.44, -0.3], [0.1, -0.27], [0.62, -0.29], [0.84, -0.27], [0.82, -0.4], [0.5, -0.5], [-0.1, -0.54], [-0.5, -0.6]], 0.13, 0.045);
const tooth = () => template('tooth', () => turned([[0, 0.06], [0.055, 0.06], [0.05, 0], [0, -0.13]], 6));
const disc = () => template('disc', () => turned([[0, -0.1], [1, -0.1], [0.96, 0.05], [0, 0.06]], 14));
function bones({ runs, blocks }) {
  const B = newBatch();
  for (const { p, u, n, R, r } of wallSpots(blocks, { cell: [3.1, 2.4], chance: 0.9, r: [0.36, 1.5], top: 0.6, foot: 0.1, max: 22 })) { const side = R() < 0.5 ? 1 : -1, at = (x, y, z, turn = 0, s = 1) => { const q = p.map((c, i) => c + (u[i] * x * side + (i === 1 ? y : 0)) * r + n[i] * z); return frame(q, u, [0, 1, 0], [side * r * s, r * s, (r * s + 0.4) / 1.4], turn); }, lean = (R() - 0.5) * 0.4, what = r > 0.5 ? R() : 0.95;
    const head = (x0, y0, k, tip) => { const m = (z) => at(x0, y0, z, tip, k); put(B, skull(), m(0), BONE); put(B, jaw(), m(0), BONE2); const spot = (x, y, w, h) => put(B, disc(), m(0.165 * (r * k + 0.4) / 1.4).multiply(new THREE.Matrix4().makeTranslation(x, y, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(w, 0.2, h)), HOLE);
      spot(-0.4, 0.27, 0.19, 0.2); spot(0.04, 0.16, 0.1, 0.08); spot(0.74, 0.13, 0.055, 0.045); for (let i = 0; i < 6; i++) put(B, tooth(), m(0.04).multiply(new THREE.Matrix4().makeTranslation(0.06 + i * 0.14, -0.17, 0.03)), BONE); };
    const back = (x, y, turn, q) => put(B, vertebra(), at(x, y, 0.03, Math.PI / 2 + turn, 1).multiply(new THREE.Matrix4().makeScale(q * 1.35, 0.19, q)), (a, b) => (Math.abs(b) > 0.4 ? BONE2 : BONE));
    if (what < 0.62 && r > 0.95) { // the whole animal, curled up asleep: head, neck, ribs and tail
      const L = [[0.44, 0.5], [0.3, 0.62], [0.12, 0.68], [-0.07, 0.67], [-0.26, 0.6], [-0.44, 0.48], [-0.59, 0.32], [-0.69, 0.13], [-0.74, -0.07], [-0.72, -0.27], [-0.64, -0.45], [-0.51, -0.6], [-0.35, -0.71], [-0.17, -0.77], [0.01, -0.79], [0.18, -0.77]];
      L.forEach(([x, y], i) => { const [a, b] = [L[Math.max(0, i - 1)], L[Math.min(L.length - 1, i + 1)]]; back(x, y, Math.atan2(b[1] - a[1], b[0] - a[0]), 0.115 * (i < 2 ? 0.8 : i < 8 ? 1 : 1 - (i - 7) * 0.085)); });
      for (let i = 0; i < 6; i++) { const [x, y] = L[i + 2]; put(B, rib(i), at(x, y, 0.01, 0.1 + i * 0.27, 0.56), (a, b) => (b < -0.75 ? BONE2 : BONE)); }
      put(B, bone(), at(-0.28, -0.36, 0.02, 1.1, 0.26), BONE); put(B, bone(), at(0.02, -0.42, 0.02, 0.5, 0.24), BONE); head(0.62, 0.2, 0.36, -0.5);
    } else if (what < 0.5) { // a back with its ribs
      for (let i = 0; i < 9; i++) { const t = i / 8 * 2 - 1; back(t * 0.92, 0.56 - 0.22 * t * t, -0.42 * t, 0.13 * (1 - 0.35 * Math.abs(t))); }
      for (let i = 0; i < 6; i++) { const t = (i - 2.5) / 3.3; put(B, rib(i), at(t * 0.92, 0.5 - 0.22 * t * t, 0.01, 0, 1), (x, y) => (y < -0.75 ? BONE2 : BONE)); }
    } else if (what < 0.86) { head(0, 0, Math.min(1, 0.8 / r), lean * 0.6);
    } else { const s = 0.9 + 0.2 * R(); put(B, bone(), at(0, 0, 0.02, lean * 2 + Math.PI / 2 * (R() < 0.5 ? 0.6 : 1.3), 0.9 * s), (x, y) => (Math.abs(y) > 0.8 ? BONE2 : BONE)); } }
  for (const { p, out, R } of edgeSpots(runs, { every: 3.6, jitter: 0.4, chance: 0.55, ends: 0.6, kinds: ['free', 'wall'], max: 24 })) put(B, bone(), standing(p.map((x, i) => x - out[i] * (0.5 + 0.2 * R()) + (i === 1 ? 0.03 : 0)), [0, 1, 0], 0.26 + 0.1 * R(), R() * TAU, Math.PI / 2 + (R() - 0.5) * 0.3), (x, y) => (Math.abs(y) > 0.8 ? BONE2 : BONE));
  return batchMesh(B);
}
export default {
  id: 'desert_fossil', label: 'Desert: fossil cliffs', words: { cover: 'Dust', earth: 'Rock' }, design: { cover: DUST, earth: { v1: CHALK, v2: CHALK } },
  shape: { overhang: 0.15, capT: 0.4, capR: 0.46, capBevel: 0.185, bodyR: 0.36, bodyBevel: 0.22 }, lipShade: 0.78, sideTop: 1.04, sideBottom: 0.88, blades: false, curved: {},
  cover: { paint: flatPaint(DUST), patch: 7, tint: { warm: [1.03, 1, 0.95], cool: [0.96, 0.95, 0.97], soft: [0.2, 0.8] }, material: { finish: warm(0.9) } },
  sides: { tint: { warm: [1.03, 1, 0.96], cool: [0.96, 0.94, 0.93], freq: [1 / 7, 1 / 3, 1 / 7] }, glow: '#4a3d28', material: { finish: warm(0.9) } },
  vary: { label: 'Fossils',
    v2: { label: 'Shells', cover: { material: { paint: overlay('prints', prints, 8, DUST, 'ground', 1) } }, sides: wallFor('v2', CHALK, overlay('chalk', beds(CHALK, '#fffdf4', '#ecd6ae', '#c9a672', 221, 0), 8, CHALK, 'wall')), dress: shells },
    v1: { label: 'Bones', design: { cover: SAND, earth: { v1: GOLD, v2: GOLD } }, cover: { paint: flatPaint(SAND), material: { paint: overlay('tracks', tracks, 10, SAND, 'ground', 1) } }, sides: wallFor('v1', GOLD, overlay('gold', beds(GOLD, '#fbdca8', '#d9a264', '#a8703c', 231, 0), 8, GOLD, 'wall')), dress: bones } },
};
