// Motorboat "Waddle": a chubby clinker-built motor launch. Every part is laid out from one set of hull lines (wid, sheerAt), so
// planks, rails, decks, fenders and the inside always meet. y = 0 is the water surface; the keel hangs below it.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, THREE, clamp, mix, sstep, TAU } = K;

const COL = { hull: '#fffaf0', blue: '#3579ee', blueD: '#2559c0', wood: '#c9793a', woodD: '#96502a', honey: '#e9a95a', cream: '#ffeccb', red: '#ee3f45', redD: '#b92a3c', yellow: '#ffd23f', rope: '#ecc98c', ropeD: '#b98a4e', steel: '#4a5878', brass: '#ffc23d', ink: '#26345e', foam: '#f4fdff' };
const NAME = 'Waddle';

// ---------- hull lines. s: 0 stern to 1 stem, v: 0 keel to 1 sheer
const N = 2.7;
const yKeel = (s) => -0.33 + 0.17 * Math.pow(sstep(0.55, 1.1, s), 1.2);
const ySheer = (s) => 0.6 + (s > 0.35 ? 0.5 * Math.pow((s - 0.35) / 0.65, 2) : 0.1 * Math.pow((0.35 - s) / 0.35, 2));
const zStern = (v) => -1.2 - 0.12 * v;
const zStem = (v) => 0.98 + 0.62 * (1 - Math.pow(1 - v, 1.7));
const beam = (s) => (s > 0.4 ? 0.93 * Math.pow(Math.max(0, 1 - Math.pow((s - 0.4) / 0.6, 2.5)), 0.7) : 0.93 - 0.15 * Math.pow((0.4 - s) / 0.4, 2));
const vOf = (t) => 1 - Math.pow(Math.max(0, Math.cos(t * Math.PI / 2)), 2 / N);
const full = (v) => Math.pow(Math.sqrt(Math.max(0, 1 - Math.pow(1 - clamp(v, 0, 1), N))), 2 / N) * (0.94 + 0.06 * v);
const half = (s, v) => beam(s) * mix(full(v), Math.pow(Math.max(v, 0), 0.95) * (0.82 + 0.18 * v * v), sstep(0.42, 1, s));
const at = (s, v) => V3(half(s, v), mix(yKeel(s), ySheer(s), v), mix(zStern(v), zStem(v), s));
// where is height y at length z on the hull? -> [s, v]
function locate(z, y) { let s = 0.5, v = 0.5; for (let i = 0; i < 14; i++) { v = clamp((y - yKeel(s)) / (ySheer(s) - yKeel(s)), 0, 1); s = clamp((z - zStern(v)) / (zStem(v) - zStern(v)), 0, 1); } return [s, v]; }
const wid = (z, y) => half(...locate(z, y));
const sheerAt = (z) => ySheer(clamp((z - zStern(1)) / (zStem(1) - zStern(1)), 0, 1));
const FLOOR = 0.1, DASH = 0.36, AFT = -0.98, KEEL = -0.385;

// ---------- little builders
const paintAll = (g, c) => { const q = new THREE.Color(c); return K.tint(g, () => [q.r, q.g, q.b]); };
// grid of points -> surface. rows of equal length; uv from fn or 0..1
function sheet(rows, { uv = null, deg = 45, flip = false } = {}) {
  const pos = [], u = [], idx = [], W = rows[0].length;
  rows.forEach((r, j) => r.forEach((p, i) => { pos.push(p.x, p.y, p.z); const q = uv ? uv(p, i / (W - 1), j / (rows.length - 1)) : [i / (W - 1), j / (rows.length - 1)]; u.push(q[0], q[1]); }));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; flip ? idx.push(a, d, b, a, c, d) : idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals();
  return K.crease(g, deg);
}
// pull an outline [[side, up], ...] along a path. side = path x up
function sweep(pts, prof, { up = V3(0, 1, 0), caps = true, deg = 50, scale = () => 1 } = {}) {
  const n = pts.length, rows = pts.map((p, i) => { const T = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), sd = T.clone().cross(up).normalize(), u = sd.clone().cross(T).normalize(), k = scale(i / (n - 1)); return [...prof, prof[0]].map((q) => p.clone().addScaledVector(sd, q[0] * k).addScaledVector(u, q[1] * k)); });
  const list = [sheet(rows, { deg })];
  if (caps) for (const e of [0, n - 1]) { const r = rows[e], c = r.slice(0, -1).reduce((a, b) => a.add(b), V3(0, 0, 0)).divideScalar(prof.length); list.push(sheet([r, r.map(() => c)], { flip: e !== 0 ? false : true })); }
  // outward check on the side wall
  const g = list[0], P = g.attributes.position, Nn = g.attributes.normal; let d = 0; const mid = Math.floor(n / 2), c = pts[mid]; for (let i = 0; i < P.count; i++) { const w = V3().fromBufferAttribute(P, i).sub(c); if (w.length() < 0.25) d += w.dot(V3().fromBufferAttribute(Nn, i)); }
  if (d < 0) for (const q of list) { K.flip(q); const m = q.attributes.normal; for (let i = 0; i < m.array.length; i++) m.array[i] *= -1; }
  return K.merge(list);
}
const bar = (w, h, r = 0.35) => { const a = w / 2, b = h / 2, c = Math.min(a, b) * r * 2; return [[-a, -b], [a, -b], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c]]; };
// a plank or block with its long top edges rounded off, cut along its longer side
const block = (w, h, d, q = 0.3) => (w > d ? K.place(sweep([V3(0, 0, -w / 2), V3(0, 0, w / 2)], bar(d, h, q)), { r: [0, Math.PI / 2, 0] }) : sweep([V3(0, 0, -d / 2), V3(0, 0, d / 2)], bar(w, h, q)));
// twisted rope along a path: grooves and light/dark strands
function rope(pts, r, { seg = 8, rings = 20, twist = 0.5, up = V3(0, 1, 0), groove = 0.8 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), R = typeof r === 'function' ? r : () => r, fr = [];
  for (let j = 0; j <= rings; j++) { const p = c.getPointAt(j / rings), T = c.getTangentAt(j / rings), sd = T.clone().cross(up).normalize(); fr.push([p, sd, sd.clone().cross(T).normalize()]); }
  const g = K.skinGrid(seg, rings, (u, v) => { const j = Math.round(v * rings), [p, sd, n] = fr[j], a = u * TAU + j * twist, k = R(v) * (Math.round(u * seg) % 2 ? groove : 1.04); return p.clone().addScaledVector(sd, Math.cos(a) * k).addScaledVector(n, Math.sin(a) * k); }, { capA: true, capB: true });
  const uv = g.attributes.uv, a = new THREE.Color(COL.rope), b = new THREE.Color(COL.ropeD); let i = 0; return K.tint(g, () => { const q = Math.round(uv.getX(i++) * seg) % 2 ? b : a; return [q.r, q.g, q.b]; });
}

// ---------- pictures
let deckTex, artTex = {}, glassTex;
const deckMap = () => (deckTex ??= K.paint(128, 128, (g, w, h) => {
  const c = ['#eeb067', '#e6a357', '#f2b870', '#e9a95d'], r = K.rng(5);
  for (let i = 0; i < 4; i++) { g.fillStyle = c[i]; g.fillRect(i * w / 4, 0, w / 4, h); for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(150,82,34,${0.07 + r() * 0.07})`; g.fillRect(i * w / 4 + 5 + r() * 22, 0, 1.5, h); } }
  for (let i = 0; i < 4; i++) { g.fillStyle = '#a9622f'; g.fillRect(i * w / 4 - 1.5, 0, 3.5, h); g.fillStyle = 'rgba(255,232,180,.55)'; g.fillRect(i * w / 4 + 2, 0, 2, h); }
}, { wrap: true }));
// the boat's emblem: a plump little duck looking toward the mast
const duck = (g, x, y, k, c) => { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = '#ff8a3d'; g.beginPath(); g.ellipse(-0.98, -0.36, 0.3, 0.13, -0.08, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(-0.78, 0.2); g.bezierCurveTo(-0.8, 1.0, 0.95, 1.05, 1.12, -0.28); g.bezierCurveTo(0.85, -0.02, 0.4, 0.02, 0, -0.02); g.lineTo(-0.7, -0.2); g.closePath(); g.fill(); g.beginPath(); g.arc(-0.42, -0.42, 0.45, 0, TAU); g.fill(); g.fillStyle = '#fff6df'; g.beginPath(); g.arc(-0.54, -0.5, 0.115, 0, TAU); g.fill(); g.restore(); };
const artMap = (C) => (artTex[C.blue] ??= K.paint(256, 256, (g) => {
  g.fillStyle = C.blueD; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#ffd96b'; g.lineWidth = 5; g.beginPath(); g.roundRect(9, 10, 238, 76, 36); g.stroke();
  g.fillStyle = '#fff6df'; g.font = '900 58px "Arial Rounded MT Bold", "Trebuchet MS", "DejaVu Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(NAME, 128, 50, 196);
  g.fillStyle = C.yellow; g.fillRect(0, 96, 256, 160); g.fillStyle = '#fff6df'; g.fillRect(0, 96, 26, 160); duck(g, 108, 172, 50, C.blueD);
}));
const glassMap = () => (glassTex ??= K.paint(128, 64, (g, w, h) => { g.fillStyle = 'rgba(150,222,255,.36)'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.72)'; for (const [x, k] of [[24, 13], [44, 5], [88, 9]]) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + k, h); g.lineTo(x + k + 18, 0); g.lineTo(x + 18, 0); g.fill(); } }));

const FENDERS = [[1, 0.28], [1, -0.98], [-1, 0.22], [-1, -0.62]], RING = [1, -0.36], DROPS = 34;
const SEAT = 0.37, WHEEL = [0, 0.755, -0.125], TILT = 0.52;

function build(opts = {}) {
  const C = { ...COL, ...(opts.colors || {}) }, M = new K.Model('motorboat'), lift = opts.ashore ? -KEEL : 0;
  // joints
  M.joint('boat', null, [0, lift, 0]); M.joint('wheel', 'boat', WHEEL, [-TILT, 0, 0]); M.joint('spin', 'wheel');
  M.joint('motor', 'boat', [0, 0.7, -1.4], [opts.ashore ? 0.62 : 0, 0, 0]); M.joint('cowl', 'motor', [0, 0.06, -0.14]); M.joint('prop', 'motor', [0, -1.02, -0.36]);
  M.joint('bell', 'boat', [0, sheerAt(0.93) + 0.37, 0.93]); M.joint('pole', 'boat', [0.6, sheerAt(-1.13), -1.13], [-0.12, 0, 0]);
  const FL = 4, flen = 0.66; for (let i = 0; i < FL; i++) M.joint('flag' + i, i ? 'flag' + (i - 1) : 'pole', i ? [0, 0, -flen / FL] : [0, 0.9, -0.02]);
  FENDERS.forEach(([s, z], i) => M.joint('fender' + i, 'boat', [s * (wid(z, sheerAt(z)) + 0.045), sheerAt(z) + 0.01, z]));
  M.joint('ring', 'boat', [RING[0] * (wid(RING[1], 0.55) + 0.05), sheerAt(RING[1]) + 0.0, RING[1]]);
  M.joint('foam'); M.joint('waveL'); M.joint('waveR'); M.joint('wake');
  M.root.updateMatrixWorld(true);
  const names = Object.keys(M.J), bag = {};
  // every part becomes one of a handful of skinned meshes, each piece stuck to its joint
  const put = (kind, geo, joint = 'boat', o = null, weights = null) => {
    if (o) K.place(geo, o); geo.applyMatrix4(M.J[joint].matrixWorld); const n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { if (weights) weights(i).forEach(([j, w], k) => { si[i * 4 + k] = names.indexOf(j); sw[i * 4 + k] = w; }); else { si[i * 4] = names.indexOf(joint); sw[i * 4] = 1; } }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bag[kind] ??= []).push(geo);
  };
  const add = (kind, geo, color, joint, o) => put(kind, color ? paintAll(geo, color) : geo, joint, o);
  const both = (kind, geo, color, joint, o) => { if (o) K.place(geo, o); if (color) paintAll(geo, color); const m = K.mirrorX(geo); put(kind, geo, joint); put(kind, m, joint); };

  // ---- hull: eight overlapping planks a side, blue below, white above, closed by the transom
  const edges = [0, 0.24, 0.44, 0.6, 0.72, 0.805, 0.88, 0.945, 1], ST = 18, sOf = (i) => { const q = i / ST; return mix(q, 1 - Math.pow(1 - q, 1.7), 0.75); };
  const lap = (s, t, k) => { const v = vOf(t), p = at(s, v), a = at(s, vOf(Math.max(0, t - 0.02))), b = at(s, vOf(Math.min(1, t + 0.02))), dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; p.x += dy / l * k; p.y -= dx / l * k; p.x = Math.max(p.x, 0); return p; };
  for (let e = 0; e < 8; e++) {
    const c = e < 4 ? C.blue : C.hull, lo = [], mid = [], hi = [], under = [], gap = e > 2 && e < 7 ? 0.02 : 0;
    for (let i = 0; i <= ST; i++) { const s = sOf(i); lo.push(lap(s, edges[e], e ? 0.034 : 0.002)); mid.push(lap(s, edges[e + 1] - gap, 0.006)); hi.push(lap(s, edges[e + 1], 0.004)); if (e) under.push(lap(s, edges[e], 0.003)); }
    const g = sheet([lo, mid]); const dark = gap ? sheet([mid, hi]) : null; if (dark) { if (dark.attributes.normal.getX(4) < 0) { K.flip(dark); dark.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } both('gloss', dark, '#' + new THREE.Color(c).multiply(new THREE.Color('#b9b3c4')).getHexString()); } if (g.attributes.normal.getX(4) < 0) { K.flip(g); g.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); }
    both('gloss', K.shadeBelow(g, -0.3, 0.05, 0.8), null); const col = new THREE.Color(c).multiplyScalar(e < 4 ? 1 : 1.32); for (const q of bag.gloss.slice(-2)) K.tint(q, () => [col.r, col.g, col.b]);
    if (e) { const u = sheet([under, lo], { flip: false }); const dk = new THREE.Color(c).multiplyScalar(0.62); if (u.attributes.normal.getY(0) > 0) { K.flip(u); u.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } K.tint(u, () => [dk.r, dk.g, dk.b * 1.12]); both('gloss', u, null); }
    const m = (p) => V3(-p.x, p.y, p.z), T = sheet([[m(lo[0]), lo[0]], [m(hi[0]), hi[0]]]); if (T.attributes.normal.getZ(0) > 0) { K.flip(T); T.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } add('gloss', T, c);
  }
  // keel and stem in one piece of timber, and two runners so it stands level on land
  const kl = []; for (let i = 0; i <= 8; i++) { const s = i / 8; kl.push(V3(0, yKeel(s) - 0.012, mix(zStern(0) - 0.0, zStem(0), s))); } for (let i = 1; i <= 8; i++) { const v = i / 8; kl.push(V3(0, mix(yKeel(1), ySheer(1) + 0.05, v), zStem(v) + 0.012)); }
  add('satin', sweep(kl, bar(0.09, 0.086), { up: V3(1, 0, 0) }).clone(), C.wood);
  const run = []; for (let i = 0; i <= 8; i++) { const z = mix(-1.0, 0.42, i / 8); run.push(V3(wid(z, -0.27) * 0.62, KEEL + 0.03 + 0.045 * Math.pow(Math.abs(i / 4 - 1), 4), z)); } both('satin', sweep(run, bar(0.07, 0.06)), C.blueD);

  // ---- wood round the top: rubbing strake outside, cap rail on top, transom board
  const railS = (off, dy, n = 17) => { const l = []; for (let i = 0; i <= n; i++) { const q = i / n, s = mix(q, 1 - Math.pow(1 - q, 1.7), 0.75), p = at(s, 1); l.push(V3(Math.max(0, p.x + off), p.y + dy, p.z + (s > 0.9 ? off * 0.5 * (s - 0.9) * 10 : 0))); } return l; };
  both('satin', sweep(railS(-0.02, 0.03), bar(0.17, 0.085, 0.5)), C.wood);
  both('satin', sweep(railS(0.03, -0.085), bar(0.07, 0.08, 0.5)), C.blueD);
  const tb = at(0, 1); add('satin', block(tb.x * 2 + 0.09, 0.08, 0.15), C.wood, 'boat', { p: [0, tb.y + 0.028, tb.z] });
  both('satin', block(0.17, 0.05, 0.2), C.woodD, 'boat', { p: [tb.x - 0.07, tb.y + 0.075, tb.z + 0.08] });

  // ---- inside: planked floor, cream sides with ribs, front and back walls
  const zs = []; for (let i = 0; i <= 12; i++) zs.push(mix(-1.2, DASH + 0.04, i / 12)); const inn = (z, y) => wid(z, y) - 0.075, metre = (p) => [p.x * 2 + 0.125, p.z * 2];
  put('deck', sheet([zs.map((z) => V3(-inn(z, FLOOR), FLOOR, z)), zs.map((z) => V3(inn(z, FLOOR), FLOOR, z))], { uv: metre, flip: false }));
  const wall = [0, 0.34, 0.68, 1].map((k) => zs.map((z) => { const y = mix(FLOOR - 0.01, sheerAt(z) + 0.02, k); return V3(inn(z, y), y, z); })), wg = sheet(wall); if (wg.attributes.normal.getX(5) > 0) { K.flip(wg); wg.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } both('satin', K.shadeBelow(wg, FLOOR - 0.05, 0.5, 0.7), C.cream);
  for (const z of [-0.9, -0.2, 0.1]) { const l = []; for (let i = 0; i <= 3; i++) { const y = mix(FLOOR, sheerAt(z), i / 3); l.push(V3(inn(z, y) - 0.008, y, z)); } both('satin', sweep(l, bar(0.06, 0.04), { up: V3(1, 0, 0), caps: false }), C.honey); }
  // decks: curved, planked. fore deck runs into the stem, a short one at the stern
  const deck = (z0, z1, n, camber) => { const r = []; for (let i = 0; i <= n; i++) { const z = mix(z0, z1, 1 - Math.pow(1 - i / n, 1.3)), w = Math.max(0.001, wid(z, sheerAt(z)) - 0.05), y = sheerAt(z) + 0.018, row = []; for (let k = -4; k <= 4; k++) { const x = k / 4; row.push(V3(-x * w, y + camber * (1 - x * x) * Math.min(1, w * 2), z)); } r.push(row); } return sheet(r, { uv: metre }); };
  const camF = 0.075, fd = deck(DASH - 0.03, 1.56, 12, camF), ad = deck(-1.3, AFT, 3, 0.03); for (const g of [fd, ad]) { if (g.attributes.normal.getY(3) < 0) { K.flip(g); g.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } put('deck', g); }
  const deckY = (x, z) => { const w = wid(z, sheerAt(z)) - 0.05, u = clamp(x / w, -1, 1); return sheerAt(z) + 0.018 + (z > 0 ? camF : 0.03) * (1 - u * u) * Math.min(1, w * 2); };
  const wallAt = (z, face, c) => { const lo = [], hi = []; for (let k = -4; k <= 4; k++) { const q = k / 4; lo.push(V3(q * inn(z, FLOOR), FLOOR, z)); const x = q * (inn(z, sheerAt(z)) + 0.02); hi.push(V3(x, deckY(x, z) - 0.004, z)); } const g = sheet([lo, hi]); if (g.attributes.normal.getZ(0) * face < 0) { K.flip(g); g.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } add('satin', K.shadeBelow(g, FLOOR, 0.45, 0.72), c); const l = hi.map((p) => p.clone().add(V3(0, 0.0, 0))); add('satin', sweep(l, bar(0.07, 0.06, 0.5)), C.woodD); };
  wallAt(DASH - 0.02, -1, C.wood); wallAt(AFT, 1, C.wood);

  // ---- bench: a plank on two rounded legs with a fat buttoned cushion and a little backrest
  const bw = inn(-0.52, 0.25) - 0.015; add('satin', block(bw * 2, 0.05, 0.42), C.woodD, 'boat', { p: [0, SEAT - 0.115, -0.53] });
  both('satin', block(0.07, SEAT - 0.13 - FLOOR + 0.02, 0.32), C.wood, 'boat', { p: [0.36, (SEAT - 0.13 + FLOOR) / 2, -0.53] });
  const pad = K.loft([[-0.05, 0.60, 0.185, 0, 5], [-0.03, 0.635, 0.21, 0, 5], [0.0, 0.645, 0.218, 0, 5], [0.03, 0.63, 0.205, 0, 4.6], [0.046, 0.5, 0.15, 0, 4], [0.048, 0.1, 0.05, 0, 3]], { seg: 20, rings: 6 }); add('satin', pad, C.red, 'boat', { p: [0, SEAT - 0.045, -0.53] });
  add('satin', K.loft([[-0.011, 0.635, 0.212, 0, 5], [-0.011, 0.655, 0.228, 0, 5], [0.011, 0.655, 0.228, 0, 5], [0.011, 0.635, 0.212, 0, 5]], { seg: 20, rings: 3, capA: false, capB: false }), C.cream, 'boat', { p: [0, SEAT - 0.045, -0.53] });

  // ---- ship's wheel on a stout column, two round dials beside it
  const wj = M.J.wheel.matrixWorld, nose = V3(0, 0, 0.02).applyMatrix4(wj); nose.y -= lift; add('satin', K.tube([nose, V3(0, 0.735, 0.1), V3(0, 0.67, DASH + 0.02)], (v) => 0.034 + 0.03 * v * v, (v) => 0.034 + 0.03 * v * v, { seg: 8, rings: 5 }), C.steel);
  add('satin', new THREE.TorusGeometry(0.185, 0.032, 6, 18), C.woodD, 'spin'); add('metal', K.ball(0.055, 0.055, 0.04, 12), C.brass, 'spin', { p: [0, 0, -0.012] });
  for (let i = 0; i < 6; i++) add('satin', K.lathe([[0.02, 0.03], [0.016, 0.19], [0.03, 0.255], [0.02, 0.29], [0, 0.295]], { seg: 6, smoothing: 1 }), i ? C.wood : C.yellow, 'spin', { r: [0, 0, i / 6 * TAU] });
  both('metal', K.lathe([[0, 0], [0.085, 0, 1], [0.085, 0.02], [0.07, 0.034, 1], [0.062, 0.022]], { seg: 14, smoothing: 1 }), C.brass, 'boat', { p: [0.4, 0.58, DASH - 0.02], r: [-Math.PI / 2, 0, 0] });
  both('satin', new THREE.CircleGeometry(0.066, 14), '#fffaf0', 'boat', { p: [0.4, 0.58, DASH - 0.046], r: [0, Math.PI, 0] }); both('satin', new THREE.BoxGeometry(0.014, 0.055, 0.006), C.red, 'boat', { p: [0.39, 0.595, DASH - 0.05], r: [0, 0, 0.5] });

  // ---- windscreen: one bent pane, raked back, in a fat white frame
  const scr = (u, h) => { const a = u * 1.22, x = 0.665 * Math.sin(a) / Math.sin(1.22), z = 0.44 + 0.27 * (Math.cos(a) - Math.cos(1.22)) / (1 - Math.cos(1.22)), H = 0.36 * Math.pow(1 - Math.pow(Math.abs(u), 5), 0.5) + 0.02, base = deckY(x, z) + 0.012; return V3(x * (1 - 0.06 * h * H / 0.36), base + h * H, z - 0.13 * h * H / 0.36); };
  const us = []; for (let i = 0; i <= 14; i++) us.push(Math.sin((i / 14 - 0.5) * Math.PI)); put('glass', sheet([0, 0.5, 1].map((h) => us.map((u) => scr(u, h)))));
  const top = us.map((u) => scr(u, 1)), bot = us.map((u) => scr(u, 0)); add('gloss', K.tube(top, 0.034, 0.034, { seg: 6, rings: 22 }), C.hull); add('satin', sweep(bot, bar(0.07, 0.06, 0.5)), C.woodD);
  both('gloss', K.ball(0.044, 0.044, 0.044, 8), C.hull, 'boat', { p: top.at(-1).toArray() });

  // ---- bow: lamp on the stem head, thick rope fender round the bow, bell on its bracket, two cleats
  const by = ySheer(1) + 0.045, bz = zStem(1) - 0.09; add('satin', K.lathe([[0.1, 0], [0.105, 0.03], [0.075, 0.05], [0.05, 0.075], [0.05, 0.1]], { seg: 12, smoothing: 1 }), C.woodD, 'boat', { p: [0, by - 0.02, bz] });
  const lamp = { p: [0, by + 0.175, bz - 0.1], r: [Math.PI / 2, 0, 0], s: 1.14 }; add('metal', K.lathe([[0, -0.03], [0.05, -0.015], [0.095, 0.04], [0.118, 0.11], [0.13, 0.15], [0.13, 0.178], [0.106, 0.182]], { seg: 20, smoothing: 1 }), C.brass, 'boat', lamp);
  add('glow', K.lathe([[0.108, 0.172], [0.08, 0.2], [0.04, 0.215], [0, 0.218]], { seg: 20, smoothing: 1 }), '#fff3b8', 'boat', lamp);
  const bowPt = (s, sg) => { const v = 0.76, p = at(s, v); return V3(sg * (p.x + 0.055), p.y, p.z + 0.05 * sstep(0.8, 1, s)); }, bs = [0.82, 0.88, 0.93, 0.97], mp = [...bs.map((s) => bowPt(s, -1)), V3(0, at(1, 0.76).y - 0.015, at(1, 0.76).z + 0.085), ...bs.slice().reverse().map((s) => bowPt(s, 1))];
  add('satin', rope(mp, (v) => 0.045 + 0.055 * Math.pow(Math.sin(clamp(v, 0.02, 0.98) * Math.PI), 0.8), { rings: 30, twist: 0.4, groove: 0.86 }), null);
  for (const q of [0.03, 0.97]) { const p = new THREE.CatmullRomCurve3(mp, false, 'centripetal').getPoint(q); add('satin', K.ball(0.066, 0.066, 0.066, 8), C.red, 'boat', { p: p.toArray() }); }
  const byy = deckY(0, 0.93); add('satin', K.tube([V3(-0.135, byy - 0.01, 0.93), V3(-0.135, byy + 0.2, 0.93), V3(-0.09, byy + 0.3, 0.93), V3(0, byy + 0.33, 0.93), V3(0.09, byy + 0.3, 0.93), V3(0.135, byy + 0.2, 0.93), V3(0.135, byy - 0.01, 0.93)], 0.03, 0.03, { seg: 6, rings: 12, up: V3(0, 0, 1) }), C.woodD); both('satin', K.ball(0.045, 0.02, 0.045, 10), C.woodD, 'boat', { p: [0.135, byy + 0.006, 0.93] });
  const yb = M.J.bell.position.y; const dyb = byy + 0.31 - yb; add('metal', K.lathe([[0, -0.012], [0.03, -0.02], [0.05, -0.05], [0.058, -0.1], [0.08, -0.145], [0.1, -0.165, 1], [0.092, -0.175], [0.055, -0.13], [0, -0.08]].reverse(), { seg: 14, smoothing: 1 }), C.brass, 'bell', { p: [0, dyb, 0], s: 1.12 }); add('satin', K.ball(0.028, 0.034, 0.028, 8), C.red, 'bell', { p: [0, dyb - 0.2, 0] });
  M.J.bell.userData.dy = dyb;

  // ---- name boards on both bows, bent to the hull
  for (const sg of [1, -1]) {
    const n = 14, z0 = 0.34, z1 = 0.98, face = [], rim = [], low = []; const pt = (z, k, out) => { const y = sheerAt(z) - 0.265 + k * 0.105, x = wid(z, y), e = 0.02, dz = (wid(z + e, y) - wid(z - e, y)) / (2 * e), dy = (wid(z, y + e) - wid(z, y - e)) / (2 * e), l = Math.hypot(1, dy, dz); return V3(sg * (x + out / l), y - dy * out / l, z - dz * out / l); };
    for (const k of [-1, 0, 1]) { const r = []; for (let i = 0; i <= n; i++) { const q = 0.5 + 0.5 * Math.sign(i / n - 0.5) * Math.pow(Math.abs(i / n * 2 - 1), 0.55), z = mix(z0, z1, q), e = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(q * 2 - 1) - 0.7) / 0.3, 2))) + 0.05); r.push([z, k * e, q]); } face.push(r); }
    const uvs = (p, i, j) => { const q = face[Math.round(j * 2)][Math.round(i * n)]; return [sg > 0 ? 1 - q[2] : q[2], mix(1 - 96 / 256, 1, 0.5 + q[1] * 0.5)]; };
    const fix = (g) => { if (g.attributes.normal.getX(3) * sg < 0) { K.flip(g); g.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } return g; }; put('art', fix(sheet(face.map((r) => r.map((q) => pt(q[0], q[1], 0.05))), { uv: uvs })));
    const loop = [...face[0], ...face[2].slice().reverse(), face[0][0]]; for (const q of loop) { rim.push(pt(q[0], q[1], 0.05)); low.push(pt(q[0], q[1], 0)); } const rg = sheet([low, rim], { deg: 60 }), P = rg.attributes.position, Q = rg.attributes.normal; let d = 0; const cc = pt(0.66, 0, 0.02); for (let i = 0; i < P.count; i++) d += V3().fromBufferAttribute(P, i).sub(cc).dot(V3().fromBufferAttribute(Q, i)); if (d < 0) { K.flip(rg); Q.array.forEach((q, i, a) => (a[i] = -q)); } add('satin', rg, C.yellow);
  }

  // ---- flag on a leaning staff
  add('satin', K.lathe([[0.05, 0], [0.05, 0.03], [0.03, 0.06], [0.027, 0.09], [0.022, 1.12], [0, 1.125]], { seg: 8, smoothing: 1 }), C.woodD, 'pole', { p: [0, 0.02, 0] }); add('metal', K.ball(0.052, 0.052, 0.052, 10), C.brass, 'pole', { p: [0, 1.17, 0] });
  const fr = []; for (const k of [-1, 0, 1]) { const r = []; for (let i = 0; i <= 12; i++) { const q = i / 12; r.push(V3(0, 0.0 + k * mix(0.215, 0.07, Math.pow(q, 1.25)) - 0.0, -q * flen)); } fr.push(r); }
  const fg = sheet(fr, { uv: (p, i, j) => [i, (j) * (1 - 96 / 256)] }), fp = fg.attributes.position, fz = []; for (let i = 0; i < fp.count; i++) fz.push(clamp(-fp.getZ(i) / flen * FL, 0, FL - 0.001));
  put('art', fg, 'flag0', null, (i) => { const x = fz[i] - 0.5, a = Math.max(0, Math.floor(x)), t = clamp(x - a, 0, 1), b = Math.min(FL - 1, a + 1); return x < 0 ? [['flag0', 1]] : [['flag' + a, 1 - t], ['flag' + b, t]]; });

  // ---- rope fenders and the life ring, each hanging from the rail
  FENDERS.forEach(([s, z], i) => { const j = 'fender' + i, x0 = s * (Math.max(wid(z, 0.3), wid(z, 0.42)) + 0.105 - (wid(z, sheerAt(z)) + 0.045)); put('satin', rope([V3(s * -0.07, 0.07, 0), V3(s * 0.02, 0.075, 0), V3(s * 0.052, 0.01, 0), V3(x0, -0.13, 0)], 0.018, { seg: 6, rings: 4, up: V3(0, 0, 1) }), j);
    put('satin', rope([V3(x0, -0.13, 0), V3(x0, -0.2, 0), V3(x0, -0.3, 0), V3(x0, -0.4, 0), V3(x0, -0.46, 0)], (v) => 0.045 + 0.05 * Math.pow(1 - Math.pow(Math.abs(v * 2 - 1), 3.5), 0.6), { rings: 9, twist: 0.26, groove: 0.88, up: V3(0, 0, 1) }), j); add('satin', K.ball(0.038, 0.03, 0.038, 6), C.red, j, { p: [x0, -0.125, 0] }); });
  const rx = RING[0] * (wid(RING[1], 0.35) + 0.1) - M.J.ring.position.x, ry = -0.3; for (let i = 0; i < 8; i++) { const g = new THREE.TorusGeometry(0.17, 0.072, 8, i % 2 ? 5 : 3, (i % 2 ? 0.56 : 0.225) * Math.PI / 1.57 ); K.place(g, { r: [0, 0, (Math.floor(i / 2) + (i % 2 ? 0.143 : -0.143)) * Math.PI / 2 ] }); add('gloss', g, i % 2 ? C.red : '#fffaf0', 'ring', { p: [rx, ry, 0], r: [0, Math.PI / 2, 0] }); }
  { const lp = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = 0.247 + 0.014 * Math.abs(Math.sin(a * 2)); lp.push(V3(rx, ry + Math.cos(a) * r, Math.sin(a) * r)); } add('satin', K.tube(lp, 0.014, 0.014, { seg: 4, rings: 24, closed: true, up: V3(1, 0, 0) }), C.rope, 'ring'); put('satin', rope([V3(-0.075, 0.08, 0), V3(0.015, 0.085, 0), V3(0.047, 0.02, 0), V3(rx, ry + 0.24, 0)], 0.018, { seg: 6, rings: 4, up: V3(0, 0, 1) }), 'ring'); }

  // ---- outboard motor: clamp, plump cowl with a cream belt, leg, plate, gear case, fin and a big soft propeller
  both('satin', block(0.06, 0.28, 0.2), C.steel, 'motor', { p: [0.1, -0.05, 0.06] }); add('satin', block(0.26, 0.09, 0.12), C.steel, 'motor', { p: [0, 0.02, 0] });
  const cow = (l, c, n = 3) => add('gloss', K.loft(l, { seg: 20, rings: n, capA: true, capB: true }), c, 'cowl', { s: [1.14, 1.1, 1.1] });
  cow([[-0.06, 0.12, 0.13, -0.01, 2.4], [-0.02, 0.175, 0.19, -0.01, 2.6], [0.06, 0.2, 0.225, -0.01, 2.7], [0.115, 0.205, 0.232, -0.01, 2.7]], C.redD, 4); cow([[0.1, 0.205, 0.232, -0.01, 2.7], [0.106, 0.222, 0.25, -0.01, 2.7], [0.15, 0.224, 0.252, -0.01, 2.7], [0.158, 0.208, 0.235, -0.01, 2.7]], '#fff6df');
  cow([[0.145, 0.208, 0.236, -0.01, 2.7], [0.22, 0.215, 0.245, -0.015, 2.6], [0.32, 0.196, 0.228, -0.025, 2.5], [0.4, 0.145, 0.175, -0.04, 2.3], [0.435, 0.08, 0.1, -0.05, 2.1], [0.445, 0.012, 0.015, -0.055, 2]], C.red, 10);
  add('satin', K.rbox(0.17, 0.05, 0.05, 0.02, 1), '#fff6df', 'cowl', { p: [0, 0.29, 0.25], r: [-0.12, 0, 0] });
  add('metal', K.tube([V3(0.11, 0.0, -0.17), V3(0.12, -0.02, -0.26), V3(0.12, 0.04, -0.325), V3(0.12, 0.14, -0.32)], (v) => 0.026 + 0.012 * v, (v) => 0.026 + 0.012 * v, { seg: 8, rings: 7, up: V3(1, 0, 0) }), '#dfe6f2', 'cowl'); add('satin', K.ball(0.031, 0.004, 0.031, 10), C.ink, 'cowl', { p: [0.12, 0.143, -0.32] });
  add('satin', K.loft([[-1.0, 0.035, 0.09, -0.15, 2.2], [-0.8, 0.042, 0.1, -0.15, 2.2], [-0.4, 0.058, 0.1, -0.14, 2.4], [-0.05, 0.085, 0.115, -0.14, 2.6], [0.03, 0.12, 0.14, -0.14, 2.6]], { seg: 14, rings: 7 }), C.steel, 'motor'); add('satin', K.loft([[-0.014, 0.12, 0.2, 0, 2.4], [0, 0.13, 0.21, 0, 2.4], [0.014, 0.12, 0.2, 0, 2.4]], { seg: 16 }), C.steel, 'motor', { p: [0, -0.8, -0.19] });
  add('satin', K.loft([[-0.19, 0.012, 0.012], [-0.15, 0.045, 0.045], [-0.05, 0.066, 0.066], [0.1, 0.058, 0.058], [0.15, 0.05, 0.05]], { seg: 12, rings: 8 }), C.steel, 'motor', { p: [0, -1.02, -0.19], r: [-Math.PI / 2, 0, 0] }); add('satin', K.extrude([[-0.08, 0], [0.09, 0], [0.03, -0.13], [-0.03, -0.13]], 0.03, { bevel: 0.01, bevelSeg: 1 }), C.steel, 'motor', { p: [0, -1.05, -0.17], r: [0, Math.PI / 2, 0] });
  add('metal', K.loft([[-0.03, 0.05, 0.05], [0.03, 0.048, 0.048], [0.075, 0.024, 0.024], [0.085, 0.003, 0.003]], { seg: 10, rings: 5 }), C.brass, 'prop', { r: [-Math.PI / 2, 0, 0] });
  for (let i = 0; i < 3; i++) { const g = K.ball(0.066, 0.09, 0.016, 8); K.place(g, { r: [0, 0.6, 0] }); K.place(g, { p: [0, 0.105, 0] }); add('metal', g, C.brass, 'prop', { r: [0, 0, i / 3 * TAU] }); }

  // ---- water: a foam collar at the waterline, two curling bow waves and a wake. Hidden on land
  if (!opts.ashore) {
    const line = []; for (let i = 0; i <= 26; i++) { const z = mix(-1.25, 1.335, 1 - Math.pow(1 - i / 26, 1.4)); line.push(V3(wid(z, 0), 0, z)); } const loop = [...line, ...line.slice(0, -1).reverse().map((p) => V3(-p.x, 0, p.z))], c = 0.0;
    const inR = [], outR = []; loop.forEach((p, i) => { const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length], t = b.clone().sub(a).normalize(), n = V3(t.z, 0, -t.x); if (n.dot(V3(p.x, 0, p.z * 0.4)) < 0) n.negate(); const w = 0.13 + 0.035 * Math.sin(i * 1.7) + 0.018 * Math.sin(i * 0.8 + 1); inR.push(p.clone().addScaledVector(n, -0.05).setY(0.012 + c)); outR.push(p.clone().addScaledVector(n, w).setY(0.012 + c)); }); inR.push(inR[0]); outR.push(outR[0]);
    const g = sheet([inR, outR]); if (g.attributes.normal.getY(0) < 0) { K.flip(g); g.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } add('satin', g, C.foam, 'foam');
    for (const [k, sg] of [['L', -1], ['R', 1]]) { const w = K.tube([V3(0.03, 0.0, 1.32), V3(0.34, 0.05, 1.12), V3(0.76, 0.08, 0.72), V3(1.08, 0.05, 0.16), V3(1.34, 0.0, -0.5)], (v) => 0.02 + 0.11 * Math.sin(Math.pow(v, 1.35) * Math.PI), (v) => 0.012 + 0.085 * Math.sin(Math.pow(v, 1.15) * Math.PI), { seg: 7, rings: 12 }); K.lumpy(w, (p) => { p.y += 0.02 * Math.sin(p.z * 14); }); if (sg < 0) K.place(w, { s: [-1, 1, 1] }); add('satin', K.gradY(w, -0.02, 0.14, '#a9e4fb', '#ffffff'), null, 'wave' + k); }
    for (const sg of [-1, 1]) { const l = []; for (let i = 0; i <= 14; i++) { const q = i / 14, c = 0.14 + 0.5 * Math.pow(q, 0.8), h = 0.13 * Math.pow(Math.sin(Math.PI * clamp(q * 0.93 + 0.07, 0, 1)), 0.55) * (1 + 0.16 * Math.sin(i * 1.9)); l.push([V3(sg * (c - h * 0.7), 0.014, -1.55 - q * 1.25), V3(sg * (c + h), 0.014, -1.55 - q * 1.25)]); } const w = sheet(l); if (w.attributes.normal.getY(0) < 0) { K.flip(w); w.attributes.normal.array.forEach((q, i, a) => (a[i] = -q)); } add('satin', w, C.foam, 'wake'); }
    add('satin', K.lumpy(K.ball(0.3, 0.09, 0.26, 12), (p) => { p.y *= 1 + 0.3 * Math.sin(p.x * 19) * Math.cos(p.z * 17); }), '#ffffff', 'wake', { p: [0, 0, -1.72] });
  }

  // ---- materials: seven meshes for everything
  const mats = { gloss: K.mat('#ffffff', { finish: 'gloss', env: 0.1, spec: 0.35, emissive: '#cfd8e8', glow: 0.035 }), satin: K.mat('#ffffff', { finish: 'satin' }), metal: K.mat('#ffffff', { finish: 'metal', env: 0.42 }), deck: K.mat('#ffffff', { finish: 'matte', map: deckMap() }), art: K.mat('#ffffff', { finish: 'satin', map: artMap(C), emissive: '#ffffff', glow: 0.28, side: THREE.DoubleSide }), glass: K.mat('#ffffff', { finish: 'gloss', map: glassMap(), transparent: true, side: THREE.DoubleSide, depthWrite: false }), glow: K.glow('#fff3b8') };
  for (const k in bag) { if (k === 'glow') bag[k].forEach((g) => g.deleteAttribute('color')); M.skin(K.merge(bag[k]), mats[k], names, { name: k, shadow: k !== 'glow' }).userData.keep = true; }
  // the lid: writes depth only, so the see-through water is never drawn inside the boat
  const lz = []; for (let i = 0; i <= 10; i++) lz.push(mix(AFT, DASH - 0.03, i / 10)); const lid = sheet([lz.map((z) => V3(-inn(z, sheerAt(z)), sheerAt(z), z)), lz.map((z) => V3(inn(z, sheerAt(z)), sheerAt(z), z))]);
  M.add(lid, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), 'boat', { name: 'waterlid', shadow: false, receive: false, order: 1 });
  // drops and engine puffs, moved by animate()
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), K.mat('#ffffff', { finish: 'crisp', unique: true }), DROPS); drops.name = 'drops'; drops.userData.keep = true; drops.frustumCulled = false; const z0 = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < DROPS; i++) { drops.setMatrixAt(i, z0); drops.setColorAt(i, new THREE.Color('#ffffff')); } M.root.add(drops); drops.geometry.boundingBox = new THREE.Box3(V3(-0.01, 0, -0.01), V3(0.01, 0.01, 0.01)); M.drops = drops;
  M.socket('seat', 'boat', [0, SEAT, -0.5]); M.socket('gripL', 'wheel', [-0.2, 0.0, -0.01]); M.socket('gripR', 'wheel', [0.2, 0.0, -0.01]); M.socket('exhaust', 'cowl', [0.12, 0.17, -0.32]); M.socket('lamp', 'boat', [0, by + 0.165, bz + 0.1]);
  return M.bake();
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = V3(0, 0, 0), _s = V3(0, 0, 0), _c = new THREE.Color();
const LOOP = 1.7;
function animate(group, t, { anim = 'idle', ashore = false } = {}) {
  const M = group.userData.model, J = M.rest(), w = K.wave, land = ashore, B = J.boat;
  let heave = 0, pitch = 0, roll = 0, yaw = 0, steer = 0, revs = 0, wind = 0.25, kick = 0, shake = 0, ring = 0, wave = 0.0001, run = 0, u = 9, swing = 0;
  if (anim === 'bounced') u = t % LOOP;
  if (!land) { heave = 0.022 * w(t, 0.5); pitch = 0.022 * w(t, 0.5, 0.2); roll = 0.035 * w(t, 0.37, 0.1); }
  if (anim === 'idle' && !land) { revs = 5; shake = 0.35; const h = t % 3.4; kick = h < 0.5 ? K.jelly(h, 5, 9) * Math.min(1, h * 30) * 0.6 : 0; swing = 0.09 * w(t, 0.37, -0.05); ring = 0.12 * w(t, 0.75); steer = 0.12 * w(t, 0.23); }
  if (anim === 'drive' || anim === 'turn') { // bow up, skipping over the ripples
    run = 1; revs = 34; shake = 1; wind = 1; wave = 1; const chop = Math.abs(w(t, 1.1)); heave = 0.035 + 0.04 * chop; pitch = -0.13 - 0.035 * w(t, 1.1, 0.12) ; roll *= 0.6; swing = 0.16 + 0.07 * w(t, 2.2); ring = 0.3 * w(t, 2.2, 0.1); steer = 0.12 * w(t, 0.6);
    if (anim === 'turn') { const a = Math.sin(t * TAU / 4), e = Math.sign(a) * Math.pow(Math.abs(a), 0.6); steer = e; const lag = Math.sin((t - 0.18) * TAU / 4), l = Math.sign(lag) * Math.pow(Math.abs(lag), 0.6); roll += 0.24 * l; yaw = -0.3 * l; pitch += 0.03; }
  }
  if (anim === 'bounced') { // Pip lands: down it goes, up it pops, then rocks itself quiet
    const hit = Math.min(1, u / 0.09), k = K.jelly(u - 0.07, 1.75, 2.6) * hit, r = K.jelly(u - 0.12, 1.4, 2.2) * hit;
    if (land) { K.squash(B, 0.1 * K.jelly(u - 0.05, 4, 7) * hit); B.position.y = -KEEL * B.scale.y; } else { heave -= 0.23 * k; pitch += 0.09 * r; roll += 0.1 * K.jelly(u - 0.2, 1.2, 2) * Math.min(1, u / 0.25); }
    ring = 1.0 * Math.sin(u * 17) * Math.exp(-u * 2) * hit; swing = 0.75 * Math.abs(Math.sin(u * 6.5)) * Math.exp(-u * 2.2) * hit; kick = 1.5 * K.jelly(u - 0.1, 5.5, 4) * hit * (u > 0.05 ? 1 : 0); revs = land ? 0 : 5; shake = land ? 0 : 0.4; steer = 0.5 * Math.sin(u * 9) * Math.exp(-u * 2.6); wind = 0.35 + 0.9 * Math.exp(-u * 2) * hit; const p = J.pole; p.rotation.x += 0.16 * Math.sin(u * 13) * Math.exp(-u * 2.6) * hit;
  }
  B.position.y += heave; B.rotation.set(pitch, yaw, roll);
  J.spin.rotation.z = steer * 1.1; J.motor.rotation.y = steer * 0.42; J.motor.rotation.x += 0.05 * kick; J.cowl.rotation.z = 0.02 * shake * w(t, 9) + 0.12 * kick; J.cowl.position.y += 0.006 * shake * w(t, 11, 0.3) + 0.035 * Math.max(0, kick); K.squash(J.cowl, 0.012 * shake * w(t, 7) + 0.09 * kick); J.prop.rotation.z = t * revs;
  J.bell.position.y += J.bell.userData.dy; J.bell.rotation.x = ring + pitch * -0.6; J.bell.position.y -= J.bell.userData.dy;
  for (let i = 0; i < 4; i++) { const b = J['flag' + i], f = mix(1.1, 2.6, clamp(wind, 0, 1)); b.rotation.y = (i ? 1 : 0.5) * mix(0.2, 0.34, wind) * Math.sin(t * TAU * f - i * 1.15); b.rotation.x = (i ? 1 : 0.6) * mix(-0.16, -0.01, clamp(wind, 0, 1)) + (anim === 'bounced' ? 0.3 * Math.sin(u * 11 - i * 0.7) * Math.exp(-u * 2.4) : 0); }
  FENDERS.forEach(([s], i) => { const a = clamp(swing * (0.75 + 0.25 * Math.sin(i * 2.1 + t * 3)) - s * roll * 0.5, 0, 0.9); J['fender' + i].rotation.set(run * 0.22 + 0.5 * swing * Math.sin(t * 7 + i), 0, s * a); }); J.ring.rotation.set(run * 0.12 + 0.35 * swing * Math.sin(t * 6), 0, RING[0] * clamp(swing * 0.75 - RING[0] * roll * 0.4, 0, 0.7));
  // water dressing
  const D = M.drops; let n = 0; const drop = (x, y, z, r, c = '#ffffff') => { if (n >= DROPS) return; _m.compose(_p.set(x, y, z), _q, _s.setScalar(Math.max(0, r))); D.setMatrixAt(n, _m); D.setColorAt(n++, _c.set(c)); };
  if (!land) {
    const f = J.foam, k = 1 + 0.02 * w(t, 0.5, 0.3) + (anim === 'bounced' ? 0.5 * (1 - Math.exp(-u * 3)) * (u < 1 ? 1 : 0) : 0); f.scale.set(k, 1, 1 + (k - 1) * 0.7); if (run) f.scale.set(0.97, 1, 0.9); if (anim === 'bounced') { const fade = sstep(0.55, 1, u); f.position.y -= 0.03 * (u < 1 ? fade : 1 - sstep(1, 1.35, u)); } f.rotation.y = yaw;
    for (const s of ['L', 'R']) { const q = J['wave' + s], g = wave * (0.92 + 0.1 * w(t, 2.2, s === 'L' ? 0 : 0.4)) * (anim === 'turn' ? 1 + 0.35 * (s === 'L' ? -1 : 1) * -Math.sign(steer) * Math.abs(roll) * 3 : 1); q.scale.set(Math.max(1e-4, wave), Math.max(1e-4, g), Math.max(1e-4, wave)); q.rotation.y = yaw; } J.wake.scale.setScalar(Math.max(1e-4, wave)); J.wake.scale.y *= 1 + 0.25 * w(t, 5); J.wake.rotation.y = yaw;
    if (run) { for (let i = 0; i < 16; i++) { const a = (t * 1.7 + i * 0.317) % 1, s = i % 2 ? 1 : -1, r = (i * 0.618) % 1, cy = Math.cos(yaw), sy = Math.sin(yaw), x = s * (0.3 + 0.35 * r + a * (0.5 + r * 0.35)), z = 1.0 - r * 0.35 - a * 1.1; drop(x * cy + z * sy, 0.08 + (1.5 + r) * a * (1 - a), z * cy - x * sy, (0.03 + 0.03 * r) * (1 - a * a)); } for (let i = 0; i < 10; i++) { const a = (t * 1.9 + i * 0.231) % 1, r = (i * 0.618) % 1, cy = Math.cos(yaw), sy = Math.sin(yaw), x = (r - 0.5) * (0.4 + a * 0.7), z = -1.7 - a * 0.75; drop(x * cy + z * sy, 0.05 + 1.7 * a * (1 - a) * (0.6 + r * 0.6), z * cy - x * sy, 0.055 * (1 - a * 0.8)); } }
    if (anim === 'bounced' && u < 0.75) for (let i = 0; i < 20; i++) { const a = u / 0.75, q = i / 20 * TAU, r = (i * 0.618) % 1; drop(Math.sin(q) * (0.95 + a * 0.6), 0.02 + (2.0 + r * 1.4) * a * (1 - a), Math.cos(q) * (1.4 + a * 0.55), (0.045 + 0.03 * r) * (1 - a * a)); }
  }
  // engine puffs from the exhaust: small ones as it idles, one fat one at each hiccup
  if (!land) { group.updateMatrixWorld(true); const e = _s.setFromMatrixPosition(J.exhaust.matrixWorld); group.worldToLocal(e); const ex = e.x, ey = e.y, ez = e.z; const puff = (a, r, i) => drop(ex + 0.05 * Math.sin(i * 2 + a * 3), ey + a * (run ? 0.18 : 0.42), ez - a * (run ? 0.8 : 0.2), r * Math.sin(Math.PI * Math.pow(a, 0.55)), '#dfe7f0'); if (anim === 'bounced') { for (let i = 0; i < 4; i++) { const a = (u - 0.12 - i * 0.16) / 0.7; if (a > 0 && a < 1) puff(a, 0.11 - i * 0.015, i); } } else if (anim === 'idle') { const h = (t % 3.4) / 0.9; if (h < 1) puff(h, 0.09, 1); } for (let i = 0; i < 3; i++) puff((t * 0.9 + i / 3) % 1, 0.045, i); }
  while (n < DROPS) D.setMatrixAt(n++, _m.makeScale(0, 0, 0)); D.instanceMatrix.needsUpdate = true; if (D.instanceColor) D.instanceColor.needsUpdate = true;
}

// Pip at the wheel
function buildDriven(opts) { const g = build(opts), M = g.userData.model, pip = makePip(); M.J.boat.add(pip.root); pip.root.position.set(0, SEAT + 0.15 - 0.345 * 1.25, -0.5); g.userData.pip = pip; return g; }
function animateDriven(g, t, o) {
  animate(g, t, o); const pip = g.userData.pip, J = g.userData.model.J, P = pip.joints; pip.pose(t, 'drive', o.dt ?? 1 / 60);
  const turn = o.anim === 'turn' ? J.spin.rotation.z : 0; let hop = 0; if (o.anim === 'bounced') { const u = t % LOOP; hop = 0.1 * Math.max(0, Math.sin(u * 7)) * Math.exp(-u * 2.6); } pip.root.position.y = SEAT + 0.15 - 0.345 * 1.25 + hop;
  for (const [k, s] of [['L', -1], ['R', 1]]) { P['leg' + k].rotation.set(-1.4, 0, s * 0.1); P['shin' + k].rotation.x = 1.3; P['foot' + k].rotation.set(0.05, s * 0.15, 0); }
  P.head.rotation.y = turn * -0.35 + Math.sin(t * 0.9) * 0.1; P.spine.rotation.z = -J.boat.rotation.z * 0.5; P.spine.rotation.x = 0.04;
  const a = clamp(J.spin.rotation.z, -0.55, 0.55); J.gripL.position.set(-0.2 * Math.cos(a), -0.2 * Math.sin(a), -0.01); J.gripR.position.set(0.2 * Math.cos(a), 0.2 * Math.sin(a), -0.01); g.updateMatrixWorld(true); const v = V3(0, 0, 0); for (const k of ['L', 'R']) pip.reach(k, J['grip' + k].getWorldPosition(v));
}

const HIT = [
  { type: 'box', size: [1.88, 1.0, 1.85], pos: [0, -0.36, -0.4], bouncy: true, note: 'hull and rails; landing on it plunges the boat and bounces Pip' },
  { type: 'box', size: [1.5, 0.98, 0.52], pos: [0, -0.24, 0.785], bouncy: true, note: 'front deck' },
  { type: 'box', size: [0.84, 0.98, 0.5], pos: [0, -0.02, 1.3], bouncy: true, note: 'pointed bow with the lamp post' },
  { type: 'box', size: [1.32, 0.42, 0.34], pos: [0, 0.68, 0.53], note: 'windscreen' },
  { type: 'box', size: [0.46, 1.68, 0.5], pos: [0, -0.5, -1.55], bouncy: true, note: 'outboard motor, down to the propeller' },
];
export default {
  id: 'boat', label: 'Motorboat', family: 'Vehicles', old: 'boat', ground: 'water',
  blurb: 'The boat is now a proper little wooden launch called Waddle, with a pointed bow, overlapping planks and an inside you can look down into. It keeps the white and blue hull, wooden deck, red life ring, red motor and yellow flag.',
  build, animate, anims: ['idle', 'drive', 'turn', 'bounced'], hitbox: HIT,
  views: [
    { label: 'On the water', ground: 'water' },
    { label: 'Ashore', ground: 'grass', opts: { ashore: true }, anims: ['idle', 'bounced'], hitbox: HIT.map((h, i) => (i === 4 ? { ...h, size: [0.46, 1.2, 0.95], pos: [0, 0.42, -1.72] } : { ...h, pos: [h.pos[0], h.pos[1] - KEEL, h.pos[2]] })) },
    { label: 'Driven by Pip', ground: 'water', build: buildDriven, animate: animateDriven, anims: ['drive', 'turn', 'idle', 'bounced'] },
  ],
  bounce: 'The whole boat plunges, pops back up and rocks itself quiet. The bell clangs, the flag whips, the rope fenders and life ring swing out, the motor hiccups puffs of smoke and a ring of water jumps up.',
  notes: 'y = 0 is the water surface: the hull sits 0.39 m into the water and the propeller reaches 0.5 m down. On land raise joint "boat" by 0.385 m, tilt joint "motor" to x = 0.62 and hide the water joints (the build option ashore: true does all three). Joints: boat (heave, pitch, roll), spin (steering wheel, z), motor (steers on y, tilts on x), cowl (engine shake), prop (z), bell (x), pole, flag0 to flag3, fender0 to fender3, ring. Water joints foam, waveL, waveR and wake lie on the surface and do not rock with the hull; shrink them to hide them. Mesh "drops" holds spray and smoke. Mesh "waterlid" is invisible and keeps see-through water from showing inside the boat: keep it in the opaque pass, drawn after the hull and before the water. The main hull box covers the cockpit at rail height, so switch it off for Pip while Pip is on board. Sockets: seat, gripL, gripR, exhaust, lamp. Colours can be changed through opts.colors (hull, blue, blueD, red, redD, yellow). The name is painted by the constant NAME.',
};
