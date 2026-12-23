// Barrel: pick up, carry, throw, kick, roll, smash.
//
// The design: a fat little toy barrel of ten thick rounded staves, two brass hoops and a painted teal belt with one daisy on it.
// The belt is the part that touches the ground when it rolls, and the daisy is on one side only, so you can see it turn. When it
// breaks, the staves fall open round the hoops like the petals of the same daisy.
//
// Everything wooden is one skinned mesh: each stave, the lid, the cork, the bottom and both hoops have their own joint, so a whole
// barrel is 3 draw calls and it can still fly to pieces.
import * as K from '../kit.js';
import { makePip } from '../pip.js';
const { V3, TAU, clamp, mix, sstep, THREE } = K;

// ---------- the shape
export const H = 0.94, MID = 0.475, BELLY = 0.42;         // height, middle of the belt, radius at the belt
const N = 10, HALF = Math.PI / N, THICK = 0.062;
const Rof = (y) => { const s = Math.abs(y - MID) / MID; return 0.288 + (BELLY - 0.288) * (1 - Math.pow(Math.min(1.05, s), 2.05)); };
const TOPS = [0, -0.004, 0.001, -0.002, 0.002, -0.001, -0.004, 0.001, -0.003, 0.002];        // nearly level: a clean ring
const TONE = [1.0, 0.94, 1.05, 0.97, 1.04, 0.95, 1.03, 0.93, 1.05, 0.97], BOARD = [0, 2, 1, 3, 0, 1, 2, 0, 3, 1];  // neighbours never share a board
const BAND = [0.312, 0.638];
const ROWS = [0, 0.014, 0.095, 0.2, 0.305, 0.42, 0.53, 0.645, 0.755, 0.855, H - 0.016, H], INROWS = [0, 4, 8, 11];
// across a stave: [angle as a share of half a stave, depth]
const COLS = [[-1, 0.017], [-0.8, 0.003], [-0.28, 0], [0.28, 0], [0.8, 0.003], [1, 0.017]], NC = COLS.length - 1;
const LID_Y = H - 0.028, BOT_Y = 0.03, HOOP_Y = [0.185, 0.765], HOOP_W = 0.088;
const C = { wood: '#c2522c', dark: '#8f3519', pale: '#f0a468', teal: '#1fbfae', tealD: '#0f8d82', cream: '#fff3d6', brass: '#ffc02e', cork: '#e8b878', orange: '#ff8a3d', yellow: '#ffd23f' };
const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const polar = (a, r, y) => V3(Math.sin(a) * r, y, Math.cos(a) * r);

// put a whole geometry on one joint
const onto = (g, j) => { const n = g.attributes.position.count, a = new Uint16Array(n * 4), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = j; w[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); return g; };
const raw = (P, T, Q, I) => { const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', F(P, 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('color', F(Q, 3)); g.setIndex(I); return g; };

// a lathe leaves empty triangles at its tip: drop them, and round the shading
const trim = (g) => { const p = g.attributes.position, a = g.index.array, I = [], q = [0, 1, 2].map(() => V3()); for (let i = 0; i < a.length; i += 3) { q.forEach((v, k) => v.fromBufferAttribute(p, a[i + k])); if (q[1].sub(q[0]).cross(q[2].sub(q[0])).length() > 1e-9) I.push(a[i], a[i + 1], a[i + 2]); } g.setIndex(I); return K.smooth(g); };

// Point on the outside of stave i. c = column 0..5, row = row number; ends are rounded over, and drop a little at the corners
function outer(i, c, row) {
  const [u, d] = COLS[c], last = ROWS.length - 1, end = row === 0 || row === last, soft = end && Math.abs(u) === 1 ? 0.007 : 0; let y = ROWS[row];
  if (row >= last - 1) y += TOPS[i] - soft; else y += soft;
  const r = Rof(y) - d - (end ? 0.016 : 0);
  return polar(i * HALF * 2 + u * HALF, r, y);
}
function stave(i) {
  const P = [], T = [], Q = [], I = [], k = TONE[i], last = ROWS.length - 1, u0 = BOARD[i] * 0.234;
  const put = (p, u, v, s) => { P.push(p.x, p.y, p.z); T.push(u, v); Q.push(s, s, s); return P.length / 3 - 1; };
  const quad = (a, b, c, d) => I.push(a, b, d, a, d, c); // a b along, c d above
  // fill between two rows that may differ in length, a below b
  const strip = (a, b) => { let i = 0, j = 0; while (i < a.length - 1 || j < b.length - 1) { if (j === b.length - 1 || (i < a.length - 1 && (i + 1) / (a.length - 1) <= (j + 1) / (b.length - 1))) { I.push(a[i], a[i + 1], b[j]); i++; } else { I.push(a[i], b[j + 1], b[j]); j++; } } };
  // outside: the picture runs up the stave, the grooves are painted darker
  const O = ROWS.map((_, r) => COLS.map(([u, d], c) => { const p = outer(i, c, r); return put(p, u0 + (0.012 + 0.21 * (u * 0.5 + 0.5)), clamp(p.y / 0.96, 0.002, 0.998), k * (d > 0.01 ? 0.5 : 1) * mix(0.74, 1, sstep(-0.02, 0.2, p.y))); }));
  for (let r = 0; r < last; r++) for (let c = 0; c < NC; c++) quad(O[r][c], O[r][c + 1], O[r + 1][c], O[r + 1][c + 1]);
  // inside, sides and ends: plain wood from the pale strip at the edge of the picture. The top gets an extra corner, so the rim is round
  const inn = (s, row) => { const e = row === 0 ? 0.005 : row === last ? -0.005 : 0, y = outer(i, 2, row).y + e; return polar((i * 2 + s) * HALF, Rof(y) - THICK, y); }, uv = [0.985, 0.5], R = INROWS, m = R.length - 1;
  const across = (r) => (r === last ? [1, 0, -1] : [1, -1]), IN = R.map((r) => across(r).map((s) => put(inn(s, r), ...uv, 1.12 * k)));
  for (let r = 0; r < m; r++) strip(IN[r], IN[r + 1]);
  for (const [s, c] of [[0, 0], [1, NC]]) { const A = ROWS.map((_, r) => put(outer(i, c, r), ...uv, 0.55 * k)), B = R.map((r) => put(inn(s ? 1 : -1, r), ...uv, 0.8 * k)); s ? strip(B, A) : strip(A, B); }
  for (const r of [0, last]) { const L = COLS.map(([, d], c) => put(outer(i, c, r), ...uv, (r ? 1.3 * k : 0.7) * (d > 0.01 ? 0.75 : 1))), B = across(r).reverse().map((s) => put(inn(s, r), ...uv, (r ? 1.2 * k : 0.6) * (Math.abs(s) === 1 ? 0.78 : 1))); r ? strip(L, B) : strip(B, L); }
  // the inside is lit as one round wall, not ten flat ones
  const g = K.crease(raw(P, T, Q, I), 58), p = g.attributes.position, n = g.attributes.normal, w = V3(), m0 = polar(i * HALF * 2, 1, 0);
  for (let v = 0; v < p.count; v++) if (w.fromBufferAttribute(n, v).dot(m0) < -0.6) { w.set(-p.getX(v), 0, -p.getZ(v)).normalize(); n.setXYZ(v, w.x, w.y, w.z); }
  return g;
}
// Round lid of three boards with soft grooves. y = the top face
function lid(y, up, rad, tone) {
  const P = [], T = [], Q = [], I = [], put = (x, h, z, s) => { P.push(x, h, z); T.push((brd + 0.5) * 0.234 + clamp(z - mid, -0.1, 0.1) * 0.9, 0.84 + x * 0.5); Q.push(s * 1.3, s * 2.7, s * 2.6); return P.length / 3 - 1; }; let brd = 0, mid = 0;
  const cut = 0.105, th = 0.034, arc = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const q = mix(a, b, i / n); return [Math.cos(q) * rad, Math.sin(q) * rad]; }), e = Math.asin(cut / rad);
  const shapes = [[...arc(-e, e, 1), ...arc(Math.PI - e, Math.PI + e, 1)], arc(e, Math.PI - e, 4), arc(Math.PI + e, TAU - e, 4)];
  shapes.forEach((s, n) => {
    const k = tone * [1, 0.9, 1.07][n], cx = s.reduce((a, q) => a + q[0], 0) / s.length, cz = s.reduce((a, q) => a + q[1], 0) / s.length; brd = [1, 0, 3][n]; mid = [0, 0.19, -0.19][n];
    const top = [], low = []; for (const [x, z] of s) { const w = 0.016 / Math.max(0.06, Math.hypot(x - cx, z - cz)); const zz = z - Math.sign(z - cz) * 0.013; top.push(put(mix(x, cx, w), y, zz, k)); low.push(put(x, y - up * th, z, k * 0.5)); }
    for (let i = 0; i < s.length; i++) { const j = (i + 1) % s.length; I.push(low[i], top[i], low[j], top[i], top[j], low[j]); if (i > 0 && i < s.length - 1) I.push(top[0], top[i + 1], top[i]); }
    const back = s.map(([x, z]) => put(x, y - up * th, z, 0.6 * k)); for (let i = 1; i < s.length - 1; i++) I.push(back[0], back[i], back[i + 1]);
  });
  const g = raw(P, T, Q, I); if (up < 0) K.flip(g); return K.crease(g, 40);
}
function cork(x, y, z) { // fat tapered plug with a rounded top
  const g = trim(K.lathe([[0.05, -0.05], [0.064, 0.012], [0.052, 0.026], [0, 0.03]], { seg: 9, smoothing: 1 })), t = lin(C.cork);
  K.tint(g, (a, h) => { const k = mix(0.6, 1.02, sstep(-0.012, 0.016, h)); return t.map((q) => q * k); }); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill([0.985, 0.02]).flat(), 2)); return K.place(K.crease(g, 60), { p: [x, y, z] });
}
function hoop(y) { // a fat round-backed brass band that leans with the belly. Its edges run below the grooves, so no daylight shows under it
  const n = N * 3, sl = (Rof(y + 0.01) - Rof(y - 0.01)) / 0.02, L = Math.hypot(1, sl), t = [sl / L, 1 / L], o = [1 / L, -sl / L], w = HOOP_W / 2, P = [], T = [], Q = [], I = [];
  const prof = [[-w, -0.02], [-w * 0.86, 0.02], [0, 0.034], [w * 0.86, 0.02], [w, -0.02]], m = prof.length, r0 = Rof(y);
  for (let i = 0; i < n; i++) for (const [a, b] of prof) { const p = polar(i / n * TAU, r0 + t[0] * a + o[0] * b, y + t[1] * a + o[1] * b); P.push(p.x, p.y, p.z); T.push(0, 0); const k = b < 0.01 ? 0.55 : 1; Q.push(k, k, k); }
  for (let i = 0; i < n; i++) { const a = i * m, b = ((i + 1) % n) * m; for (let j = 0; j < m; j++) { const k = (j + 1) % m; I.push(a + j, b + j, b + k, a + j, b + k, a + k); } }
  const parts = [K.crease(raw(P, T, Q, I), 75)];
  for (let i = 0; i < 5; i++) { const a = (i * 2 + 1) * HALF * 2, g = trim(K.lathe([[0.027, -0.006], [0.019, 0.011], [0, 0.018]], { seg: 7, smoothing: 1 })); // rivets, one on every other stave
    K.tint(g, (x, h) => (h < 0 ? 0.6 : 1.08)); const c = polar(a, r0 + o[0] * 0.031, y + o[1] * 0.031), d = polar(a, o[0], o[1]); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(K.Y, d.normalize())); g.translate(c.x, c.y, c.z); parts.push(g); }
  return K.merge(parts);
}
// the daisy lies on the very same facets as the three front staves
function daisy(list) {
  const out = []; for (const [i, cols] of list) { const P = [], T = [], Q = [], I = [], sg = (i + N / 2) % N - N / 2;
    for (const r of [4, 5, 6, 7]) for (const c of cols) { const p = outer(i, c, r), a = (sg * 2 + COLS[c][0]) * HALF, n = V3(p.x, 0, p.z).normalize(); p.addScaledVector(n, 0.0025); P.push(p.x, p.y, p.z); T.push(0.5 + a * BELLY / 0.34, 0.5 + (p.y - MID) / 0.34); const k = COLS[c][1] > 0.01 ? 0.62 : 1; Q.push(k, k, k); }
    const m = cols.length; for (let r = 0; r < 3; r++) for (let c = 0; c < m - 1; c++) { const a = r * m + c; I.push(a, a + 1, a + m + 1, a, a + m + 1, a + m); }
    const g = raw(P, T, Q, I); g.computeVertexNormals(); out.push(onto(g, i)); }
  return K.merge(out);
}

// ---------- the pictures
let woodTex, daisyTex;
const woodMap = () => (woodTex ??= K.paint(128, 128, (g, w, h) => {
  const Y = (y) => h * (1 - y / 0.96), r = K.rng(11);
  g.fillStyle = C.wood; g.fillRect(0, 0, w, h);
  const TINT = ['#c4552c', '#d86f38', '#b2442a', '#cd6230'];
  for (let c = 0; c < 4; c++) { // four boards, each its own shade, with a few long wavy grain lines like the crate's; one has a knot
    const x0 = c * 30; g.save(); g.beginPath(); g.rect(x0, 0, 30, h); g.clip(); g.fillStyle = TINT[c]; g.fillRect(x0, 0, 30, h); g.lineCap = 'round';
    const ph = r() * TAU, wob = (y, x) => x + Math.sin(y * 0.075 + ph) * 1.5 + Math.sin(y * 0.031 + ph * 2) * 1.2;
    for (let k = 0; k < 4; k++) { const x = x0 + 4.5 + k * 7 + (r() - 0.5) * 2; g.strokeStyle = k % 2 ? K.hex('#ffb070', 0.3) : K.hex(C.dark, 0.52); g.lineWidth = 1.5 + r() * 0.8; g.beginPath(); for (let y = -4; y <= h + 4; y += 4) g.lineTo(wob(y, x), y); g.stroke(); }
    if (c === 2 || c === 1) { const x = x0 + 15, y = c === 1 ? 26 : 104; K.oval(g, x, y, 4.2, 6.5, K.hex(C.dark, 0.6)); K.oval(g, x, y, 2.6, 4.5, TINT[c]); K.oval(g, x, y, 1.2, 2.2, C.dark); }
    g.restore();
  }
  // the painted belt, cream at both edges
  const a = Y(BAND[1]), b = Y(BAND[0]), q = g.createLinearGradient(0, a, 0, b); q.addColorStop(0, '#2ad2bf'); q.addColorStop(1, '#14a597'); g.fillStyle = q; g.fillRect(0, a, w, b - a); g.fillStyle = C.cream; g.fillRect(0, a, w, 4); g.fillRect(0, b - 4, w, 4);
  g.fillStyle = '#d97c46'; g.fillRect(123, 0, 5, h - 8); g.fillStyle = '#fff'; g.fillRect(123, h - 8, 5, 8); // plain texels: cut wood, and white for the cork
}));
const daisyMap = () => { if (daisyTex) return daisyTex; daisyTex = K.sticker(128, (g) => {
  const pet = (k, c) => { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i / 6 * TAU + 0.26); K.oval(g, 0, 0.47, 0.235 * k, 0.33 * k, c); g.restore(); } };
  pet(1.12, K.hex(C.tealD, 1)); pet(1, C.cream); K.oval(g, 0, 0, 0.29, 0.29, C.orange); K.oval(g, -0.05, 0.06, 0.19, 0.18, C.yellow);
}); daisyTex.wrapS = daisyTex.wrapT = THREE.ClampToEdgeWrapping; return daisyTex; };

export const JOINTS = [...Array.from({ length: N }, (_, i) => 'stave' + i), 'lid', 'cork', 'bottom', 'hoopLow', 'hoopTop'];
const PIV = Rof(0) - 0.02, CORK = [0.1, 0.03];
function build() {
  const M = new K.Model('barrel');
  M.joint('spin', null, [0, MID, 0]);                       // the middle of the belly: turn this to roll or tumble it
  for (let i = 0; i < N; i++) { M.joint('stave' + i, 'spin', polar(i * HALF * 2, PIV, -MID).toArray()); const b = M.J['stave' + i]; b.rotation.set(0, i * HALF * 2, 0, 'YXZ'); b.userData.rest.r = b.rotation.clone(); }
  M.joint('lid', 'spin', [0, LID_Y - MID, 0]); M.joint('cork', 'spin', [CORK[0], LID_Y - MID, CORK[1]]); M.joint('bottom', 'spin', [0, BOT_Y - MID, 0]);
  M.joint('hoopLow', 'spin', [0, HOOP_Y[0] - MID, 0]); M.joint('hoopTop', 'spin', [0, HOOP_Y[1] - MID, 0]);
  const J = (n) => JOINTS.indexOf(n), wood = [];
  for (let i = 0; i < N; i++) wood.push(onto(stave(i), i));
  wood.push(onto(lid(LID_Y, 1, 0.28, 1), J('lid')), onto(lid(BOT_Y, -1, 0.268, 0.7), J('bottom')), onto(cork(CORK[0], LID_Y, CORK[1]), J('cork')));
  const all = { shadow: true };
  M.skin(K.merge(wood), K.mat('#ffffff', { finish: 'satin', map: woodMap(), rim: 0.08, spec: 0.07, env: 0.03 }), JOINTS, all);
  M.skin(K.merge(HOOP_Y.map((y, i) => onto(hoop(y), J(i ? 'hoopTop' : 'hoopLow')))), K.mat(C.brass, { finish: 'metal', env: 0.35, spec: 0.55 }), JOINTS, all);
  M.skin(daisy([[N - 1, [3, 4, 5]], [0, [0, 1, 2, 3, 4, 5]], [1, [0, 1, 2]]]), K.stickerMat(daisyMap(), { finish: 'satin' }), JOINTS, all);
  return M.root;
}

// ---------- rolling on the belly. b = how far it leans to one end, radians
const edge = Array.from({ length: 61 }, (_, i) => { const y = i / 60 * H; let k = 0; while (k < ROWS.length - 2 && ROWS[k + 1] < y) k++; return [y - MID, mix(Rof(ROWS[k]), Rof(ROWS[k + 1]), (y - ROWS[k]) / (ROWS[k + 1] - ROWS[k]))]; });
function touch(b) { let best = -1, s = null; for (const [y, r] of edge) { const h = r * Math.cos(b) + y * Math.sin(b); if (h > best) { best = h; s = [y, r]; } } return { h: best, y: s[0], r: s[1], off: s[0] * Math.cos(b) - s[1] * Math.sin(b) }; }
const LEAN = 0.06, REACH = 0.95, qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1);
// pose for a distance x rolled from the middle. The turn is the distance over the radius that is touching, and the lean steers it
export function rollPose(o, x) {
  const b = LEAN * x / REACH, c = touch(b); let turn = 0, yaw = 0, z = 0; const n = 24, dx = x / n;
  for (let i = 0; i < n; i++) { const q = LEAN * (x * (i + 0.5) / n) / REACH, r = touch(q).r; turn += dx / r; yaw += dx * Math.sin(q) / r; z += Math.sin(yaw) * dx; }
  o.position.set(x, c.h, z + c.y - c.off);
  o.quaternion.setFromAxisAngle(AY, -yaw).multiply(qA.setFromAxisAngle(AX, b)).multiply(qA.setFromAxisAngle(AZ, -turn + Math.PI)).multiply(qB.setFromAxisAngle(AX, Math.PI / 2));
}

// ---------- breaking. Real contact with the ground: the lowest point of each stave decides how high it lies
const line2 = Array.from({ length: 13 }, (_, i) => { const y = i / 12 * H; return [y, Rof(y) - PIV]; });
export const BREAK_TIME = 3.4;
const ring = (t, a, n = 3, e = 0.45) => { // bounce: height after time t for a drop that first lands at time a; n bounces, each e of the last
  if (t < a) return null; let u = t - a, h = 0.2, T = 0.34; for (let i = 0; i < n; i++) { if (u < T) { const k = u / T; return 4 * h * k * (1 - k); } u -= T; h *= e * e * 1.4; T *= e * 1.25; } return 0;
};
function hoopFall(b, t, y0, up, floor, rad, spin) {
  const g = 9.5, T = (up + Math.sqrt(up * up + 2 * g * (y0 - floor))) / g;           // up in the air until T, then hops, then rattles flat
  const y = t < T ? y0 + up * t - g * t * t / 2 : floor + ring(t, T, 2);
  const s = Math.max(0, t - T), tilt = t < T ? 0.5 * Math.min(1, t / T) : 0.5 * Math.pow(1 - clamp(s / 1.15, 0, 1), 1.4), ph = spin * (t + 0.55 * s * s);
  // lean round and round: the low side runs along the floor, faster as it goes flat
  b.quaternion.setFromAxisAngle(V3(Math.cos(ph), 0, Math.sin(ph)), tilt); b.position.y = y + Math.sin(tilt) * rad * (t < T ? t / T : 1) - MID;
}
function breaking(J, t) {
  t = ((t % BREAK_TIME) + BREAK_TIME) % BREAK_TIME; const gone = 2.45, sq = t < 0.12 ? Math.sin(t / 0.12 * Math.PI) : 0, u = Math.max(0, t - 0.12);
  J.spin.scale.set(1 + sq * 0.08, 1 - sq * 0.1, 1 + sq * 0.08); J.spin.position.y = MID * (1 - sq * 0.1); if (!u) return;
  const shrink = (b, at) => { const k = clamp((t - gone - at) / 0.3, 0, 1); b.scale.setScalar(Math.max(1e-3, 1 - k * k * (2.2 * k - 1.2))); return b; };
  for (let i = 0; i < N; i++) {
    const b = J['stave' + i], v = Math.max(0, u - (i * 7 % 10) * 0.012), T = 0.44 + (i % 3) * 0.03, k = clamp(v / T, 0, 1);
    const set = v > T ? 0.3 * Math.exp(-(v - T) * 4.2) * Math.sin((v - T) * 13) : 0, a = Math.PI / 2 * k * k * (0.55 + 0.45 * k) - set * (i % 2 ? 1 : 0.75);
    let low = 1; for (const [y, z] of line2) low = Math.min(low, y * Math.cos(a) - z * Math.sin(a)); // the lowest point of its curved back
    const out = PIV + 0.23 * K.ease(k), hop = Math.sin(Math.min(1, v / T) * Math.PI) * 0.16;
    const s = shrink(b, 0.02 * i).scale.x; b.position.copy(polar(i * HALF * 2, out, -MID)); b.position.y += -low * s + hop; b.rotation.set(a, i * HALF * 2 + (i % 2 ? 0.05 : -0.04) * k, 0, 'YXZ');
  }
  hoopFall(J.hoopLow, u, HOOP_Y[0], 0.6, 0.045, 0.36, 7); hoopFall(J.hoopTop, u, HOOP_Y[1], 3.1, 0.135, 0.36, -8); shrink(J.hoopLow, 0.12); shrink(J.hoopTop, 0.2);
  // the bottom board drops flat, the lid turns over once and lands on it, the cork pops highest and lies beside them
  J.bottom.position.y = Math.max(0.005, BOT_Y - u) - MID; shrink(J.bottom, 0.1);
  { const T = 0.95, k = Math.min(1, u / T); J.lid.position.y = mix(LID_Y, 0.075, k) + 4 * 0.55 * k * (1 - k) + (ring(u, T, 2, 0.35) || 0) * 0.5 - MID; J.lid.rotation.x = -TAU * K.ease(k); shrink(J.lid, 0.15); }
  { const T = 1.2, k = Math.min(1, u / T); J.cork.position.set(mix(CORK[0], 0.13, k), mix(LID_Y, 0.137, k) + 4 * 1.0 * k * (1 - k) + (ring(u, T, 3) || 0) * 0.7 - MID, mix(CORK[1], 0.08, k)); J.cork.rotation.set(TAU * 1.25 * k, 0, 0.6 * k); shrink(J.cork, 0.25); }
}
function animate(g, t, { anim }) {
  const J = g.userData.model.rest(), s = J.spin;
  if (anim === 'roll') rollPose(s, REACH * Math.sin((t - 0.35) * 1.5));
  else if (anim === 'break') breaking(J, t);
  else if (anim === 'idle') { // now and then it rocks on its rim and settles
    const u = t % 4, k = u < 1.3 ? Math.sin(u * 9) * Math.exp(-u * 2.6) * 0.075 * sstep(0, 0.1, u) : 0, e = -Math.sign(k) * PIV;
    s.rotation.z = k; s.position.x = e - (e * Math.cos(k) + MID * Math.sin(k)); s.position.y = -e * Math.sin(k) + MID * Math.cos(k);
  }
}

// The gallery frames a view by what is drawn 0.3 s in. This empty triangle tells it how much room the movement needs
const room = (g, x, y, z) => { const m = new THREE.Mesh(raw([-x, 0, -z, x, y, z, x, y, z], [0, 0, 0, 0, 0, 0], new Array(9).fill(1), [0, 1, 2]), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.name = 'view room (not part of the model)'; g.add(m); return g; };

function carried() {
  const root = new THREE.Group(), pip = makePip(), b = build(); root.add(pip.root, b); root.userData = { pip, b }; return root;
}
// Pip's arms reach only to his ears, so the barrel lies across his chest: he leans back, a mitten on each end
const HOLD = V3(0, 0.63, 0.72), GRIP = 0.34;
function carry(g, t, { dt = 1 / 60 }) {
  const { pip, b } = g.userData; pip.pose(t, 'aim', dt); const J = pip.joints, bob = Math.sin(t * 2.1) * 0.008;
  J.spine.rotation.x = -0.1; J.head.rotation.x = 0.02;
  b.rotation.set(-0.22, 0, -Math.PI / 2 + Math.sin(t * 1.05) * 0.02); // daisy to the front, lid to his left
  const m = V3(0, MID, 0).applyEuler(b.rotation); b.position.copy(HOLD).sub(m); b.position.y += bob;
  for (const [k, s] of [['L', -1], ['R', 1]]) pip.reach(k, V3(s * GRIP, HOLD.y + bob + 0.06, HOLD.z - 0.26));
  b.updateMatrixWorld(true);
}
const STEPS = [[0.31, 0.94, 'ends: flat to stand on, flat to rest on'], [0.385, 0.72, 'shoulders, at the hoops'], [0.42, 0.38, 'belly']];
const SOLID = STEPS.map(([r, h, note]) => ({ type: 'cylinder', size: [r, h], pos: [0, h > 0.9 ? 0 : MID - h / 2, 0], note }));
const LYING = STEPS.map(([r, h, note]) => ({ type: 'cylinder', size: [r, h], pos: [0, BELLY, -h / 2], rot: [Math.PI / 2, 0, 0], note: note.split(':')[0] }));
export default {
  id: 'base_barrel', label: 'Barrel', family: 'Props',
  blurb: 'A fat toy barrel in warm red wood, with ten thick staves, brass hoops, a corked lid and a teal belt. The belt has one daisy, so you can see the barrel turn as it rolls.',
  build, animate, anims: ['idle', 'roll', 'break'], hitbox: SOLID,
  views: [
    { label: 'On the ground', anims: ['idle'] },
    { label: 'Carried', build: carried, animate: carry, anims: ['carry'], hitbox: [] },
    { label: 'Rolling', build: () => room(build(), 1.35, 0.85, 0.5), anims: ['roll'], hitbox: LYING },
    { label: 'Broken', build: () => room(build(), 1.3, 0.9, 1.3), anims: ['break'], hitbox: [] },
  ],
  bounce: 'Solid, no bounce. A light landing can play the idle rock.',
  notes: `Game lookups: props.js only looks for a node called 'spin'; here it is the middle of the belly (0.475 m up) and carries everything. No other names are looked up.
Joints: stave0 to stave9 (stave0 has the daisy, pivot at the outer bottom edge), lid, cork, bottom, hoopLow, hoopTop.
Upright: three stacked solid cylinders, flat top at 0.94 m to stand on. The visible lid is 2.8 cm lower, so his boots stand on the rim.
On its side: turn the same three cylinders with the model. It should roll freely across its length, resist sliding end to end, and carry or tip Pip off as it turns. Rolling radius 0.42 m: one full turn is 2.6 m. rollPose(spin, distance) is exported and gives the exact pose, with a small steer when it leans. The old rule has roll: false and radius 0.4, so rolling needs both changed.
Carrying: the game holds props above the head, but Pip's mittens stop at 1.2 m and his bobble is at about 2.4 m, so nothing held overhead can touch his hands. This view holds the barrel at the chest instead.
Break: 3.4 s in the gallery with an empty pause; everything has shrunk away by 3.0 s. Switch the solid shapes off at 0.12 s.
The Rolling and Broken views add one empty helper triangle for framing. It is not part of build().`,
};
