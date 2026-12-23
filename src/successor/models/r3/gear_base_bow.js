// Bow: one big open D of bent wood. Two layers glued together (dark back, pale belly) are lashed with cord to a carved handle that has
// a cut-out for the arrow, a red leather grip, and pale horn tips that hold the string. The arrow is ash, steel and red feathers.
// Bare weapon: origin in the middle of the fist, limbs along Y, shoots along +Z. The arrow lies on the shelf at the wood's -X side.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
import { atlas, gearMat, colours, crisp, fill, fade, grain } from './_weapons_gear.js';
const { V3, THREE, mix, clamp, sstep, TAU } = K;
export const palette = [{ key: 'wood', label: 'Wood', design: '#8a4621' }, { key: 'pale', label: 'Light wood and string', design: '#f0cd8f' }, { key: 'red', label: 'Grip and feathers', design: '#d23c34' }];
const DESIGN = Object.fromEntries(palette.map((q) => [q.key, q.design]));
export const ARROW_Y = 0.176, DRAW = 0.3, ARROW_LEN = 0.9;
const ARROW_X = -0.05, NOCK_X = 0; // the nock sits on the string; the shaft passes the handle on its -X side

// ---------- the picture. Every length of wood is painted as an unrolled half: the ridge of its back on the left, then the side, then
// the belly (the side toward the string) on the right. Both halves, and both limbs, use the same paint, so there is no seam
const PX = 128, U = [0, 0.36, 0.43, 0.8, 0.86, 1], LAM = 0.69; // where the bevels fall across it; LAM = where the pale layer starts
const cells = (c) => ({
  limb: { at: [0, 0, 56, PX], paint(g, w, h) {
    const edge = w * LAM, dark = c('wood', '#5a2416');
    fill(g, w, h, c('wood')); fade(g, 0, 0, w * 0.36, h, c('wood', '#b8693a'), 0.75, 'left'); // the crown of the back catches the light
    grain(g, 11, -16, 70, 7, c('wood', '#62290f'), 0.5, -1); grain(g, 14, 58, 150, 7, c('wood', '#62290f'), 0.5, 1); grain(g, 31, -20, 84, 7, c('wood', '#62290f'), 0.45, 1); grain(g, 33, 60, 150, 6, c('wood', '#b8693a'), 0.5, -1);
    g.fillStyle = K.hex(c('wood', '#dc9a5c'), 0.8); g.fillRect(w * 0.365, 0, w * 0.06, h); // the worn bevel
    g.fillStyle = c('pale', '#fbbb66'); g.fillRect(edge, 0, w - edge, h); grain(g, w - 5, -10, 90, 5, c('pale', '#d8893f'), 0.5, 1); grain(g, w - 1, 50, 150, 5, c('pale', '#d8893f'), 0.5, -1);
    g.fillStyle = K.hex(c('pale', '#ffdf9a'), 0.8); g.fillRect(w * 0.79, 0, w * 0.075, h); g.fillStyle = K.hex(dark, 0.85); g.fillRect(edge - 1.2, 0, 1.6, h);
    fade(g, 0, h * 0.72, edge, h * 0.28, dark, 0.7); fade(g, 0, 0, edge, h * 0.12, dark, 0.45, 'up'); fade(g, edge, h * 0.74, w - edge, h * 0.26, c('pale', '#b05a2a'), 0.75); fade(g, edge, 0, w - edge, h * 0.12, c('pale', '#b05a2a'), 0.5, 'up');
  } },
  riser: { at: [56, 0, 30, 60], paint(g, w, h) {
    fill(g, w, h, c('wood', '#6f3519')); grain(g, 6, -10, 70, 6, c('wood', '#4b1f12'), 0.6, 1); grain(g, 19, -20, 60, 6, c('wood', '#4b1f12'), 0.6, -1); grain(g, 23, 10, 80, 4, c('wood', '#a86031'), 0.6);
    g.fillStyle = K.hex(c('wood', '#c17c46'), 0.8); g.fillRect(0, 0, 1.5, h); g.fillRect(w * 0.36, 0, w * 0.075, h); g.fillRect(w * 0.795, 0, w * 0.07, h);
    fade(g, 0, h * 0.62, w, h * 0.38, '#3a1417', 0.55); fade(g, 0, 0, w, h * 0.2, '#3a1417', 0.4, 'up');
  } },
  leather: { at: [56, 60, 30, 68], paint(g, w, h) { // one strap wound round and round: a dark overlap with a lit edge under it
    fill(g, w, h, c('red')); for (let y = 7; y < h; y += 10.8) { fade(g, 0, y, w, 5, c('red', '#8c1f2b'), 0.6, 'up'); g.fillStyle = c('red', '#861c2a'); g.fillRect(0, y - 1.6, w, 1.8); g.fillStyle = K.hex(c('red', '#ff8a6b'), 0.7); g.fillRect(0, y - 3.4, w, 1.7); }
    fade(g, 0, h * 0.86, w, h * 0.14, '#5a1020', 0.5); fade(g, 0, 0, w, h * 0.12, '#5a1020', 0.4, 'up');
  } },
  cord: { at: [86, 0, 20, 20], paint(g, w, h) { fill(g, w, h, c('pale', '#ffe2a6')); for (let i = 0; i <= 3; i++) { const y = i * h / 3; g.fillStyle = c('pale', '#a86f40'); g.fillRect(0, y - 1, w, 2); fade(g, 0, y + 1, w, 2.4, c('pale', '#c99860'), 0.8, 'up'); } } },
  horn: { at: [86, 20, 20, 40], shine: [0, 0.35], paint(g, w, h) { fill(g, w, h, c('pale', '#ffe3b0')); fade(g, 0, 0, w, h * 0.62, c('pale', '#a85c2c'), 0.95, 'up'); fade(g, 0, h * 0.72, w, h * 0.28, c('pale', '#c98a4c'), 0.6); } },
  shaft: { at: [106, 0, 22, 60], paint(g, w, h) { // nock at the bottom, head at the top
    fill(g, w, h, c('pale', '#f2d59c')); grain(g, 7, -10, 50, 4, c('pale', '#c48c4c'), 0.55); grain(g, 15, 10, 70, 4, c('pale', '#c48c4c'), 0.5); fade(g, 0, 0, w, 9, c('pale', '#9a6032'), 0.7, 'up');
    g.fillStyle = c('red'); g.fillRect(0, h * 0.68, w, 3.2); g.fillStyle = c('wood', '#6f3519'); g.fillRect(0, h - 3, w, 3);
  } },
  steel: { at: [86, 60, 20, 36], shine: [0.75, 0], paint(g, w, h) { // across: ridge to cutting edge. up: socket, blade, point
    fill(g, w, h, '#c5d1dc'); fade(g, 0, 0, w * 0.75, h, '#7f90a6', 0.75, 'left'); g.fillStyle = '#f6fbff'; g.fillRect(w * 0.78, 0, w * 0.22, h); g.fillStyle = '#6d7c92'; g.fillRect(0, h * 0.8, w, h * 0.2); g.fillStyle = '#aab8c7'; g.fillRect(0, h * 0.88, w, h * 0.06);
  } },
  fin: { at: [106, 60, 22, 44], paint(g, w, h) { // across: quill to outer edge. up: from the nock forward
    fill(g, w, h, c('red')); for (let y = -4; y < h + 12; y += 9) K.line(g, [[2, y], [w, y + 6]], K.hex(c('red', '#96202b'), 0.6), 2);
    K.poly(g, [[0, h * 0.42], [w, h * 0.42 + 6], [w, h * 0.6 + 6], [0, h * 0.6]], c('pale', '#fff0cf')); fade(g, 0, 0, w * 0.4, h, c('red', '#6f1724'), 0.7, 'left'); g.fillStyle = K.hex('#ffb79a', 0.6); g.fillRect(w - 2.5, 0, 2.5, h);
  } },
  string: { at: [86, 100, 20, 20], paint(g, w, h) { fill(g, w, h, c('pale', '#ffedbe')); fade(g, 0, 0, w * 0.5, h, c('pale', '#d9ae72'), 0.6, 'left'); } },
});
const KITS = new Map(); // one picture and one material for each set of colours, shared by every copy
function kitOf(picked) {
  const key = palette.map((q) => picked?.[q.key] || '').join(); if (KITS.has(key)) return KITS.get(key);
  const a = atlas(PX, cells(colours(DESIGN, picked || {}))), kit = { ...a, mat: gearMat({ map: a.map, shine: a.shine }) }; KITS.set(key, kit); return kit;
}

// ---------- the bow's centre line, upper half: [y, z]. The lower half mirrors it. Widths and thicknesses are half sizes
const TOP = 0.694, TIE_Y = 0.574, HORN = 1.14, LINE = new THREE.CatmullRomCurve3([[0, 0], [0.14, -0.012], [0.28, -0.056], [0.4, -0.13], [0.5, -0.226], [0.575, -0.318], [0.63, -0.36], [0.67, -0.374], [TOP, -0.369]].map((q) => V3(0, ...q)), false, 'centripetal').getPoints(80);
const zAt = (y) => { let j = 0; while (j < 79 && LINE[j + 1].y < y) j++; return mix(LINE[j].z, LINE[j + 1].z, clamp((y - LINE[j].y) / (LINE[j + 1].y - LINE[j].y), 0, 1)); };
const wide = (y) => mix(0.063, 0.036, sstep(0.2, 0.62, y)), thick = (y) => mix(0.048, 0.029, sstep(0.2, 0.62, y)), slope = (y) => V3(0, 0.01, zAt(y + 0.005) - zAt(y - 0.005)).normalize();
const TIE = ((q) => [TIE_Y + q.z * (thick(TIE_Y) * HORN + 0.01), zAt(TIE_Y) - q.y * (thick(TIE_Y) * HORN + 0.01)])(slope(TIE_Y)); // where the string leaves its loop, on the belly side

// a length of cut wood through rings { y, z, w, f, b, c, cr, l, v }: half width, front and back of the centre line, bevel, crown of
// the back, half width on the -X side if it differs, and how far up its paint
function stave(cell, kit, R, { capA = true, capB = true, deg = 30 } = {}) {
  const pos = [], uv = [], n = R.length, T = V3();
  const P = R.map((q, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(n - 1, i + 1)]; q.t ? T.copy(q.t) : T.set(0, b.y - a.y, b.z - a.z).normalize(); const { y: ty, z: tz } = T, at = (x, d) => [x, q.y - tz * d, q.z + ty * d], c = q.c ?? 0.01;
    const half = (s) => { const w = s < 0 ? q.l ?? q.w : q.w; return [at(0, q.f + (q.cr ?? 0.006)), at(s * (w - c), q.f), at(s * w, q.f - c), at(s * w, -q.b + c), at(s * (w - c), -q.b), at(0, -q.b)]; }; return [half(1), half(-1), at(0, (q.f - q.b) / 2)]; });
  const tri = (a, b, c, ua, ub, uc, rev) => { for (const [p, u] of rev ? [[a, ua], [c, uc], [b, ub]] : [[a, ua], [b, ub], [c, uc]]) { pos.push(...p); uv.push(...u); } };
  for (const h of [0, 1]) for (let i = 0; i < 5; i++) {
    for (let j = 0; j < n - 1; j++) { const v0 = R[j].v, v1 = R[j + 1].v, [a, b, c, d] = [P[j][h][i], P[j][h][i + 1], P[j + 1][h][i], P[j + 1][h][i + 1]]; tri(a, b, d, [U[i], v0], [U[i + 1], v0], [U[i + 1], v1], h); tri(a, d, c, [U[i], v0], [U[i + 1], v1], [U[i], v1], h); }
    for (const [on, j] of [[capA, 0], [capB, n - 1]]) if (on) { const v = R[j].v; tri(P[j][2], P[j][h][i], P[j][h][i + 1], [0.4, v], [U[i], v], [U[i + 1], v], (h === 1) !== (j === 0)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const q = crisp(g, deg), a = q.attributes.uv; return kit.uv(q, cell, (x, y, z, nx, ny, nz, i) => [a.getX(i), a.getY(i)]);
}
const below = (g) => { const q = g.clone(); q.applyMatrix4(new THREE.Matrix4().makeScale(1, -1, 1)); return K.flip(q); };
const JY = [0.25, 0.36, 0.47], FLEX = [0.36, 0.36, 0.28], Z0 = TIE[1], SIDES = 6;
function stringGeo(kit, s) { // from inside the horn, through the loop, to the middle, following the nock
  const g = new THREE.CylinderGeometry(0.0155, 0.0155, 1, SIDES, 1, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) > 0 === s > 0 ? s * (TIE[0] + 0.036) : ARROW_Y, p.getZ(i) + Z0);
  return kit.uv(g, 'string', (x) => [0.5 + x * 30, 0.5]);
}
function bowGeo(kit) {
  const at = (y, o) => ({ y, z: zAt(y), t: slope(y), ...o });
  // a band round the wood at y: d along the wood, e how far it stands off
  const band = (cell, y, rows, c, deg) => { const T = slope(y); return stave(cell, kit, rows.map(([d, e], i) => ({ y: y + T.y * d, z: zAt(y) + T.z * d, t: T, w: wide(y) + e, f: thick(y) + e, b: thick(y) + e, c, cr: 0.004, v: (d - rows[0][0]) / (rows.at(-1)[0] - rows[0][0]) })), { capA: false, capB: false, deg }); };
  const LY = [0.25, 0.305, 0.36, 0.41, 0.46, 0.505, 0.555];
  const limb = stave('limb', kit, LY.map((y) => at(y, { w: wide(y), f: thick(y), b: thick(y), c: 0.011, v: (y - 0.24) / 0.345 })), { capA: false, capB: false });
  const horn = stave('horn', kit, [[0.541, 0.96], [0.546, HORN], [0.6, 1.08], [0.63, 0.84], [0.654, 0.6], [0.676, 0.35], [TOP, 0.12]].map(([y, k]) => at(y, { w: wide(y) * k, f: thick(y) * k, b: thick(y) * k, c: 0.015 * k, cr: 0.006 * k, v: (y - 0.541) / (TOP - 0.541) })), { capA: false, deg: 60 }); // it covers the end of the limb; the loop sits round it
  // the handle: the back keeps the curve of the bow, the belly swells into the palm. win: the cut-out the arrow passes through
  const UP = [[0.128, 0.038, 0.036, 0.036], [0.138, 0.055, 0.046, 0.068], [0.15, 0.058, 0.047, 0.076], [0.151, 0.058, 0.047, 0.076, 1], [0.19, 0.058, 0.046, 0.066, 1], [0.222, 0.058, 0.045, 0.054, 1], [0.234, 0.058, 0.044, 0.05]], DOWN = [[0.164, 0.038, 0.036, 0.036], [0.174, 0.055, 0.046, 0.068], [0.186, 0.058, 0.047, 0.074], [0.215, 0.058, 0.046, 0.058], [0.25, 0.057, 0.044, 0.046]];
  const riser = (R) => stave('riser', kit, R.map(([y, w, f, b, on]) => at(y, { w, f, b, l: on ? 0.014 : w, c: 0.011, v: (y - 0.128) / 0.13 })), { capA: false, capB: false });
  const lash = band('cord', 0.255, [[-0.034, -0.003], [-0.0225, 0.0105], [-0.0113, 0.0055], [0, 0.0105], [0.0113, 0.0055], [0.0225, 0.0105], [0.034, -0.003]], 0.018, 75); // three turns of cord
  const loop = band('string', TIE_Y - 0.002, [[-0.0165, 0.002], [-0.0075, 0.0135], [0.0075, 0.0135], [0.0165, 0]], 0.022, 80);
  const grip = stave('leather', kit, [[-0.17, 0.84], [-0.163, 1.08], [-0.145, 1.1], [-0.135, 1], [0.1, 1], [0.112, 1.1], [0.128, 1.08], [0.135, 0.84]].map(([y, k]) => ({ y, z: zAt(Math.abs(y)) - 0.004, w: 0.05 * k, f: 0.05 * k, b: 0.054 * k, c: 0.024, cr: 0.003, v: (y + 0.17) / 0.305 })), { capA: false, capB: false, deg: 75 });
  const mark = (g, k) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(k), 3)); return g; };
  const up = [limb, horn, lash, loop]; // the colour only says which points are string; it is removed below
  return K.merge([...[...up, ...up.map(below), riser(UP), below(riser(DOWN)), grip].map((g) => mark(g, 0)), mark(stringGeo(kit, 1), 1), mark(stringGeo(kit, -1), 1)]);
}

// ---------- the arrow: origin at the nock, flies along +Z
export function arrowGeo(len = ARROW_LEN, kit = kitOf()) {
  const turn = (g) => g.rotateX(Math.PI / 2), r = 0.022, H = 0.066;
  const shaft = kit.uv(turn(K.lathe([[0, -0.018], [r * 1.1, -0.016], [r, 0.02], [r, len - 0.17]], { seg: 6, smoothing: 1 })), 'shaft', (x, y, z) => [0.5 + x / r * 0.45, 1 - z / len]);
  const head = turn(crisp(K.lathe([[r * 1.4, len - 0.205], [r * 1.4, len - 0.162, 1], [H, len - 0.156, 1], [0, len]], { seg: 4, smoothing: 1 }), 20));
  kit.uv(head, 'steel', (x, y, z) => [z < len - 0.16 ? 0.3 : Math.abs(y) / H, (z - len + 0.205) / 0.205]); // a flat leaf-shaped blade: broad from the side, thin from above
  { const p = head.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > len - 0.16) p.setX(i, p.getX(i) * 0.66); head.computeVertexNormals(); }
  const fin = kit.uv(K.extrude([[0.035, 0.014], [0.215, 0.014], [0.175, 0.044], [0.12, 0.066], [0.05, 0.078], [0.02, 0.074]], 0.012, { bevel: 0 }), 'fin', (x, y) => [y / 0.078, (x - 0.02) / 0.195]); fin.rotateY(-Math.PI / 2);
  return K.merge([shaft, head, ...[0, 1, 2].map((i) => fin.clone().rotateZ((i + 0.5) * TAU / 3))]);
}

// root.userData.setDraw(k, { arrow, ring }): k 0 to 1; ring shakes the string after a shot (metres)
export function weapon({ arrow = true, palette: picked = null } = {}) {
  const kit = kitOf(picked), M = new K.Model('base_bow'), names = ['grip', 'nock'], tie = {}; M.joint('grip'); M.joint('nock', M.root, [0, ARROW_Y, Z0]);
  for (const [s, k] of [[1, 'U'], [-1, 'D']]) { let par = 'grip', last = [0, 0]; JY.forEach((y, i) => { const n = `limb${k}${i + 1}`, z = zAt(y); M.joint(n, par, [0, s * y - last[0], z - last[1]]); last = [s * y, z]; par = n; names.push(n); }); tie[k] = M.socket('string' + k, par, [0, s * TIE[0] - last[0], TIE[1] - last[1]]); }
  const g = bowGeo(kit), mark = g.attributes.color; g.deleteAttribute('color'); let i = 0;
  M.skin(g, kit.mat, names, { name: 'bowBody', weight: (x, y) => {
    const line = mark.getX(i++) > 0.5, k = y > 0 ? 'U' : 'D', h = Math.abs(y), w = {}, b = 0.045; if (line) return h > 0.4 ? { [`limb${k}3`]: 1 } : { nock: 1 };
    let left = 1; for (let j = 2; j >= 0; j--) { const t = sstep(JY[j] - b, JY[j] + b, h) * left; if (t > 0) w[`limb${k}${j + 1}`] = t; left -= t; } if (left > 1e-4) w.grip = left; return w; } });
  const load = M.joint('load', M.root), lines = [0, 1].map((q) => M.joint('line' + q, M.root)); M.add(arrowGeo(ARROW_LEN, kit), kit.mat, load, { name: 'loadArrow' });
  const root = M.root, chain = (o) => { const q = V3(0, 0, 0); for (let p = o; p && p !== root; p = p.parent) { p.updateMatrix(); q.applyMatrix4(p.matrix); } return q; };
  const bend = (f) => { for (const [s, k] of [[-1, 'U'], [1, 'D']]) for (let j = 0; j < 3; j++) M.J[`limb${k}${j + 1}`].rotation.x = s * f * FLEX[j]; };
  const need = (z) => { const n = V3(0, ARROW_Y, z); return chain(tie.U).distanceTo(n) + chain(tie.D).distanceTo(n); };
  // how far the limbs must bend so the string keeps its length, solved once for 25 draws
  bend(0); const L0 = need(Z0), table = [0]; for (let q = 1; q <= 24; q++) { let a = 0, b = 1.5; for (let n = 0; n < 26; n++) { const m = (a + b) / 2; bend(m); need(Z0 - DRAW * q / 24) > L0 ? a = m : b = m; } table.push(a); }
  const setDraw = (k, { arrow: on = arrow, ring = 0 } = {}) => {
    k = clamp(k, 0, 1); const x = k * 24, q = Math.min(23, Math.floor(x)), z = Z0 - DRAW * k; bend(mix(table[q], table[q + 1], x - q) - ring * 2.4);
    M.J.nock.position.z = z + ring; load.position.set(NOCK_X, ARROW_Y, z); load.rotation.set(0, Math.atan2(ARROW_X - NOCK_X, -z), 0); load.scale.setScalar(1); load.visible = on; root.userData.draw = k; return z;
  };
  Object.assign(root.userData, { setDraw, load, z0: Z0, flex: table[24] }); root.stockDraw = { load, lines, setDraw }; setDraw(0); return root;
}
// the projectile as the game has it: centred, 0.12 above its origin
export function arrow({ len = ARROW_LEN, palette: picked = null } = {}) { const kit = kitOf(picked); const M = new K.Model('base_arrow'); M.add(arrowGeo(len, kit), kit.mat, M.joint('pivot', M.root, [0, 0.12, 0]), { p: [0, 0, -len / 2], name: 'arrow' }); return M.root; }

// ---------- view 0: floating over its shadow
function field(o = {}) { const M = new K.Model('gear_base_bow'), f = M.joint('float', null, [0, 0.82, 0]), w = weapon(o); w.rotation.set(-0.2, Math.PI / 2, 0, 'YXZ'); w.position.x = -0.08; f.add(w); M.root.updateMatrixWorld(true); return M.root; }
function animField(g, t) { const f = g.userData.model.rest().float; f.position.y += 0.035 * Math.sin(t * 2.2); f.rotation.y = t * 1.1; g.updateMatrixWorld(true); }

// ---------- view 1: Pip shoots
const UPPER = 0.11, FORE = 0.1, PALM = 0.108 * 0.92, S = 1.25, STRETCH = 1.5; // his short arms may grow this much, like a cartoon's, and only when the target asks for it
// put the palm on a world point: bend the elbow until the length fits, turn the arm toward it, then roll the elbow round that line
function grab(pip, k, target, roll = 0) {
  const arm = pip.joints['arm' + k], fore = pip.joints['fore' + k], a = V3(0, 0, 0), p = V3(0, 0, 0), q = new THREE.Quaternion(), pq = new THREE.Quaternion();
  pip.reach(k, target); arm.getWorldPosition(a); const far = a.distanceTo(target) / S, k1 = clamp((far - PALM + 1e-4) / (UPPER + FORE), 1, STRETCH), L1 = UPPER * k1, L2 = FORE * k1 + PALM, D = clamp(far, 0.12, L1 + L2 - 1e-4), c = (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2); fore.rotation.set(-Math.acos(clamp(c, -1, 1)), 0, 0); fore.position.y = -L1; pip.joints['hand' + k].position.y = -FORE * k1; pip.root.updateMatrixWorld(true);
  pip.J['hand' + k].getWorldPosition(p); const dir = target.clone().sub(a).normalize(); q.setFromUnitVectors(p.sub(a).normalize(), dir).premultiply(new THREE.Quaternion().setFromAxisAngle(dir, roll));
  arm.parent.getWorldQuaternion(pq); const w = arm.getWorldQuaternion(new THREE.Quaternion()).premultiply(q); arm.quaternion.copy(pq.invert().multiply(w)); pip.root.updateMatrixWorld(true); return pip.J['hand' + k].getWorldPosition(p);
}
// Pip's arms are short and his head is wide, so he stands side-on like a real archer: chest toward -X, bow arm at the target, the bow in
// front of his chest, out to his side and nearly upright, so that from behind (the game camera) both limbs, the string and the arrow stand
// clear of his body, and from the front the lower limb is seen against the ground. Every value is [string at rest, full draw].
// hips / yaw: turn of the hips and chest, cant: lean of the bow, lean / tip: spine, over the bow and toward the target. look: turn and tilt of the head, away from the bow.
// palm: middle of the string hand from the nock, in the bow's space: beside and behind it, so the arrow stays in view. grip: how far out of the palm's middle the bow sits
export const AIM = { hips: [-0.95, -0.85], yaw: [-1.4, -1.62], hand: [[-0.55, -0.565], [0.7, 0.82], [0.35, 0.41]], cant: [0.42, 0.36], lean: [0.32, 0.36], tip: [0.05, 0.08], look: [[0.03, 0.03], [-0.2, -0.25], [-0.16, -0.22]], palm: [0.06, -0.035, -0.06], grip: -0.04, rollR: 1.2, rollL: -1.1 };
const FACE = 1.5; // the whole scene is turned so his chest, face and bow are seen from the front
function buildAim(o = {}) {
  const g = new THREE.Group(), pip = makePip(), bow = weapon(o); const turn = new THREE.Group(); turn.rotation.y = FACE; g.add(turn); turn.add(pip.root, bow); const shot = arrow(o); shot.name = 'shot'; turn.add(shot); Object.assign(g.userData, { turn, pip, bow, shot }); return g;
}
const LOOP = 3.2;
function animAim(g, t, { anim = 'shoot', dt = 1 / 60 } = {}) {
  const { turn, pip, bow, shot } = g.userData; g.remove(turn); turn.rotation.y = 0; // work out the pose square to the world, then turn it
  const J = pip.joints, u = anim === 'shoot' ? t % LOOP : 1.2, A = AIM;
  // 0 nocked, 0.25-1.0 draw, hold to 1.5, let go, 1.95 the hand goes down for a new arrow, 2.3 comes up with it, 2.95 nocked
  const k = u < 1.5 ? K.ease(clamp((u - 0.25) / 0.75, 0, 1)) : 0, since = u - 1.5, ring = since > 0 ? 0.05 * Math.exp(-since * 7) * Math.sin(since * 62) : 0, kick = since > 0 ? Math.exp(-since * 5) * Math.min(1, since * 24) * 1.25 : 0;
  const f = u < 1.5 ? k : 1 - K.ease(clamp((u - 1.85) / 0.75, 0, 1)), X = (q) => mix(q[0], q[1], f), yaw = X(A.yaw), qy = (a) => new THREE.Quaternion().setFromAxisAngle(K.Y, a);
  pip.pose(t, 'stand', dt); const br = Math.sin(t / LOOP * TAU) * 0.003;
  const hy = X(A.hips); J.hips.rotation.set(0, hy, 0); J.hips.position.y -= 0.012 * k;
  // the lean is toward the bow, whatever way the chest faces
  J.spine.quaternion.copy(qy(-hy)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(X(A.tip), 0, X(A.lean)))).multiply(qy(yaw));
  // feet apart along the shot, front foot turned toward the target
  J.legR.rotation.set(0, 0, 0.3); J.legL.rotation.set(0, 0, -0.3); J.footR.rotation.set(0, 0.35, -0.3); J.footL.rotation.set(0, -0.1, 0.3); pip.root.updateMatrixWorld(true);
  // the head faces the target on its own, with a small tilt over the arrow
  J.head.quaternion.copy(J.spine.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...A.look.map(X))))); pip.root.updateMatrixWorld(true);
  const palm = grab(pip, 'R', V3(X(A.hand[0]), X(A.hand[1]) + br + kick * 0.02, X(A.hand[2]) + kick * 0.03), A.rollR);
  const reload = u > 2.25, z = bow.userData.setDraw(k, { arrow: u < 1.5 || reload, ring }), aside = Math.atan2(NOCK_X - ARROW_X, -z); // the arrow points at the target, so the bow turns a little
  bow.position.copy(palm); bow.position.x += A.grip; bow.rotation.set(kick * 0.3, aside, X(A.cant), 'ZYX'); bow.updateMatrixWorld(true);
  const P = V3(...A.palm), load = bow.userData.load, onString = V3(NOCK_X, ARROW_Y, z).add(P).applyMatrix4(bow.matrixWorld), back = V3(NOCK_X, ARROW_Y, bow.userData.z0 - DRAW).add(P).applyMatrix4(bow.matrixWorld), hip = V3(-0.47, 0.5, -0.17);
  let hand = onString; if (since > 0) { const a = K.ease(clamp(since / 0.12, 0, 1)), b = K.ease(clamp((u - 1.8) / 0.42, 0, 1)), c = K.ease(clamp((u - 2.32) / 0.6, 0, 1)); hand = back.clone().lerp(back.clone().add(V3(0.02, 0.07, -0.16)), a).lerp(hip, b).lerp(onString, c);
    if (reload) { const pop = K.ease(clamp((u - 2.25) / 0.14, 0, 1)), n = bow.worldToLocal(hand.clone()); load.scale.setScalar(Math.max(0.01, pop)); load.rotation.set(mix(0.1, 0, c), mix(-0.85, 0, c * c), 0, 'YXZ'); load.position.copy(n).sub(P.applyEuler(load.rotation)); } }
  grab(pip, 'L', hand, A.rollL);
  // the loosed arrow
  const fly = since > 0 && since < 0.3; shot.visible = fly; if (fly) { const p = V3(ARROW_X, ARROW_Y, bow.userData.z0 + ARROW_LEN / 2).applyMatrix4(bow.matrixWorld); shot.position.set(p.x, p.y - 0.12, p.z + since * 14); }
  turn.rotation.y = FACE; g.add(turn); g.updateMatrixWorld(true);
}

const HELD = [{ type: 'capsule', size: [0.4, 2.0], note: "Pip's own hitbox, unchanged by the bow" }];
export default {
  id: 'gear_base_bow', label: 'Bow', family: 'Weapons', old: 'gear_base_bow',
  blurb: 'A big open bow of two bent woods, dark outside and pale inside, lashed with cord to a carved handle with a red leather grip. Horn tips hold the string, and the arrow is ash, steel and red feathers.',
  palette,
  build: field, anims: ['idle'], animate: animField,
  hitbox: [{ type: 'cylinder', size: [0.5, 1.5], sensor: true, note: 'walk into it to pick it up' }],
  views: [
    { label: 'In the field' },
    { label: 'Aiming', build: buildAim, animate: animAim, anims: ['shoot'], hitbox: HELD },
  ],
  notes: 'Origin is the middle of the fist; it shoots along +Z. root.stockDraw = { load, lines, setDraw }. In weaponMotion.drawString, return early with group.stockDraw.setDraw(q, { arrow: q > .01 }) when setDraw exists: '
    + 'full draw is DRAW = 0.3 m (the arrow is ARROW_LEN = 0.9 m). It moves joint "nock", bends limbU1-3 and limbD1-3 so the string keeps its length, and slides joint "load" (the arrow, origin at its nock). "line0" and "line1" are empty nodes: the string is part of the skinned mesh "bowBody", so do not merge it. '
    + 'ring shakes the string and springs the limbs after a shot: .05 * exp(-7t) * sin(62t). The arrow lies on a shelf cut in the handle, just above the fist: use muzzle [-.05, .18, .6]. arrow() is the projectile, centred 0.12 above its origin. '
    + 'Aiming needs the side-on AIM pose (world metres round his feet, shooting along +Z) and arms that may stretch up to STRETCH = 1.5 times (grab() moves joints fore and hand); with both arms straight ahead the string would cut through his head. '
    + 'weapon({ arrow, palette }) and arrow({ palette }) take { wood, pale, red } and share one material for each set of colours.',
};
