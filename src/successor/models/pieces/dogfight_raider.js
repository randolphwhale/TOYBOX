// Raider Fighter: a chunky toy jet that is half bat. The nose intake is a grin, the lamps are its eyes, the twin tails are its ears and
// the wings are bat wings whose webbing is the flaps. Everything is one rig drawn as a few skinned meshes, so it stays cheap.
import * as K from '../kit.js';
const { V3, TAU, THREE, mix, clamp, sstep } = K;
const CY = 1; // height of the middle of the aircraft above y = 0

const PLUM = '#3d3768', PLUM_D = '#262144', BELLY = '#d9d3ea', CREAM = '#fff3d6', STEEL = '#c3cbe0', STEEL_D = '#6d7494', HOT = '#ffb02e', EYE = '#ffe04a';

// ---------- shapes
const spline = (S, v) => { const n = S.length - 1, x = clamp(v, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(n, i + 2)]; return b.map((_, k) => K.cr(a[k], b[k], c[k], d[k], t)); };
const along = (S) => (v) => V3(...spline(S, v));
const atX = (S, x) => { let i = 0; while (i < S.length - 2 && x > S[i + 1][0]) i++; const [x0, y0] = S[i], [x1, y1] = S[i + 1], a = S[Math.max(0, i - 1)][1], d = S[Math.min(S.length - 1, i + 2)][1]; return K.cr(a, y0, y1, d, clamp((x - x0) / (x1 - x0), 0, 1)); };
// body along Z. stations [z, half width, height above, depth below, centre y, squareness]; u = 0 under the belly, 0.5 on the spine
const hullPt = (S, bend) => (u, v) => {
  const [z, w, up, dn, cy, e] = spline(S, v), a = u * TAU, s = Math.sin(a), c = -Math.cos(a), r = 1 / Math.pow(Math.pow(Math.abs(s), e) + Math.pow(Math.abs(c), e), 1 / e);
  const p = V3(s * w * r, cy + c * r * (c > 0 ? up : dn), z); if (bend) bend(p, (s * r), v); return p;
};
const hull = (S, { seg = 32, rings = 26, bend = null, x = 0, capB = true } = {}) => { const f = hullPt(S, bend), z0 = S[0][0], z1 = S[S.length - 1][0]; const g = K.skinGrid(seg, rings, f, { capA: true, capB, vOf: (v) => (spline(S, v)[0] - z0) / (z1 - z0) }); if (x) g.translate(x, 0, 0); return g; };
// a thick plate between a front line A(v) and a back line B(v). th(v) half thickness, nose/tail = how full each edge is
const slab = (A, B, N, th, { seg = 14, rings = 12, tail = 0.35, caps = true } = {}) => K.skinGrid(seg, rings, (u, v) => {
  const a = u * TAU, q = (1 - Math.cos(a)) / 2, pr = Math.pow(Math.abs(Math.sin(a)), 0.72) * mix(1, tail, q); return A(v).lerp(B(v), q).addScaledVector(N(v), Math.sign(Math.sin(a)) * pr * th(v));
}, { capA: caps, capB: caps });
const UP = () => V3(0, 1, 0);
const paintC = (g, c) => K.tint(g, () => c);

// ---------- painted pictures (shared between copies)
const cache = new Map(); const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const hullMap = (team) => once('hull' + team, () => K.paint(256, 256, (g, w, h) => {
  const Yv = (v) => (1 - v) * h;
  K.vgrad(g, w, h, [[0, PLUM], [1, PLUM]]);
  const q = g.createLinearGradient(0, 0, w, 0); for (const [t, c] of [[0, PLUM_D], [0.24, PLUM_D], [0.38, PLUM], [0.5, '#4d4680'], [0.62, PLUM], [0.76, PLUM_D], [1, PLUM_D]]) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
  // pale belly with a soft wavy edge
  for (const s of [0, 1]) { g.fillStyle = BELLY; g.beginPath(); g.moveTo(s * w, h); for (let i = 0; i <= 40; i++) { const v = i / 40, b = 0.15 + 0.07 * sstep(0.55, 1, v) - 0.05 * sstep(0.35, 0, v); g.lineTo((s ? 1 - b : b) * w, Yv(v)); } g.lineTo(s * w, 0); g.fill(); }
  // team stripe down the spine
  g.fillStyle = team; g.fillRect(w * 0.462, Yv(0.42), w * 0.076, h);
  // panel lines: a dark groove with a light lip
  for (const v of [0.2, 0.47, 0.8]) { g.fillStyle = 'rgba(16,12,36,.55)'; g.fillRect(0, Yv(v), w, 2); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, Yv(v) + 2, w, 1.2); }
}));
const wingMap = () => once('wing', () => K.paint(256, 256, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  const ln = (p) => { K.line(g, p.map(([x, y]) => [x + 1.5, y + 2]), 'rgba(255,255,255,.9)', 2); K.line(g, p, 'rgba(90,40,60,.55)', 2.4); };
  ln([[0, 172], [256, 172]]);
}));
const badge = () => once('badge', () => K.sticker(128, (g) => { // the Raiders' mark: a grinning crescent with two fangs under a pair of slit eyes
  K.oval(g, 0, 0, 0.94, 0.94, CREAM); K.oval(g, 0, 0, 0.8, 0.8, PLUM_D);
  K.poly(g, [[-0.64, 0.14], [0, -0.42, 0.64, 0.14], [0.4, -0.62, 0, -0.62], [-0.4, -0.62, -0.64, 0.14]], CREAM);
  for (const s of [-1, 1]) { K.poly(g, [[s * 0.34, -0.12], [s * 0.1, -0.2], [s * 0.18, 0.2]], CREAM); K.poly(g, [[s * 0.12, 0.26], [s * 0.52, 0.56], [s * 0.46, 0.24, s * 0.12, 0.26]], EYE); }
}));
// headlamp eye for the +X side (mirrored for the other). modes: 0 glare, 1 shutter closed, 3 firing, 4 dazed
const lampEye = (mode, wide) => once('eye' + mode + wide, () => K.sticker(128, (g) => {
  const lid = wide ? 0.62 : 0.3, shape = (k) => { g.beginPath(); g.moveTo(-0.86 * k, -0.34 * k - (1 - k)); g.quadraticCurveTo(-0.72 * k, -0.86 * k, 0.05, -0.86 * k); g.quadraticCurveTo(0.9 * k, -0.8 * k, 0.88 * k, 0.12 * k); g.quadraticCurveTo(0.86 * k, 0.6 * k, 0.76 * k, 0.84 * k); g.quadraticCurveTo(0.0, lid * k + 0.05, -0.86 * k, -0.34 * k); g.closePath(); };
  shape(1); g.fillStyle = '#171230'; g.fill(); g.save(); shape(0.84); g.clip();
  if (mode === 1) { g.fillStyle = '#6a6299'; g.fillRect(-1, -1, 2, 2); K.line(g, [[-1, -0.5], [0, -0.35, 1, 0.1]], '#171230', 0.12); g.restore(); return; }
  const q = g.createLinearGradient(0, -0.9, 0, 0.6); const C = mode === 3 ? ['#ffffff', '#ffd23e', '#ff6a2a'] : ['#fff7b8', EYE, '#ffb21e']; q.addColorStop(0, C[0]); q.addColorStop(0.45, C[1]); q.addColorStop(1, C[2]); g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
  if (mode === 4) { g.strokeStyle = '#171230'; g.lineWidth = 0.12; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 2, r = 0.05 + i / 40 * 0.42; g.lineTo(0.14 + Math.cos(a) * r, -0.32 + Math.sin(a) * r); } g.stroke(); }
  else { K.oval(g, 0.02, -0.3, mode === 3 ? 0.13 : wide ? 0.27 : 0.2, wide ? 0.42 : 0.44, '#171230'); K.oval(g, 0.1, -0.12, 0.08, 0.11, '#ffffff'); }
  g.restore();
}));
const pilotFace = (mode) => once('pilot' + mode, () => K.sticker(128, (g) => {
  K.poly(g, [[-0.98, 0.3], [-0.5, 0.62, 0, 0.3], [0.5, 0.62, 0.98, 0.3], [0.9, -0.26, 0.42, -0.24], [0.12, -0.2, 0, -0.02], [-0.12, -0.2, -0.42, -0.24], [-0.9, -0.26, -0.98, 0.3]], '#1b1636');
  for (const s of [-1, 1]) { if (mode === 4) { K.line(g, [[s * 0.28, 0.3], [s * 0.6, 0.0]], '#fff', 0.1); K.line(g, [[s * 0.28, 0.0], [s * 0.6, 0.3]], '#fff', 0.1); } else { K.poly(g, [[s * 0.2, 0.1], [s * 0.68, 0.34], [s * 0.78, -0.12, s * 0.42, -0.12], [s * 0.2, -0.1, s * 0.2, 0.1]], '#ffffff'); K.oval(g, s * 0.4, 0.05, 0.09, 0.12, '#1b1636'); } }
  if (mode === 4) K.oval(g, 0, -0.62, 0.2, 0.16, '#7a2438'); else { K.poly(g, [[-0.34, -0.5], [0.05, -0.72, 0.44, -0.4], [0.2, -0.94, -0.34, -0.5]], '#7a2438'); }
}));
const glassMap = () => once('glass', () => K.paint(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(150,215,255,.62)'); q.addColorStop(0.3, 'rgba(165,228,255,.3)'); q.addColorStop(0.7, 'rgba(165,228,255,.3)'); q.addColorStop(1, 'rgba(150,215,255,.62)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.6)'; for (const [x, a] of [[38, 9], [50, 3.5]]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x + a, 34); g.lineTo(x + a - 3, 92); g.lineTo(x - 3, 92); g.fill(); }
}));

// ---------- what differs between the sizes
const LOOK = {
  m: { len: 1, eye: 0.44, engines: 2, barrels: 1, span: 1, fin: 1, canopy: 1 },
  s: { len: 0.86, eye: 0.54, engines: 1, barrels: 1, span: 0.86, fin: 0.85, canopy: 1.16, wide: true, fat: 1.06, gun: 0.8 },
  l: { len: 1, eye: 0.44, engines: 2, barrels: 2, span: 1.06, fin: 1.12, canopy: 0.96 },
  xl: { len: 1.04, eye: 0.4, engines: 4, barrels: 2, span: 1.1, fin: 1.1, canopy: 0.84, turret: true, fat: 1.1 },
};

// three only refreshes a skinned mesh's bind matrix in updateMatrixWorld, so measuring a scaled copy with updateWorldMatrix would count the scale twice
const fresh = function (up, down) { THREE.Object3D.prototype.updateWorldMatrix.call(this, up, down); this.bindMatrixInverse.copy(this.matrixWorld).invert(); };

function build(opts = {}) {
  const L = LOOK[opts.size] || LOOK.m, team = opts.color || '#e2383f', M = new K.Model('raider');
  M.joint('vis', null, [0, CY, 0]);
  const bins = {}, names = ['vis'];
  const J = (n, p, parent = 'vis') => { M.joint(n, parent, p); names.push(n); };
  // everything is modelled around the middle of the aircraft; it goes in a bin per material and follows one joint rigidly
  const put = (bin, g, joint = 'vis') => { const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), j = names.indexOf(joint); for (let i = 0; i < n; i++) { si[i * 4] = j; sw[i * 4] = 1; } g.translate(0, CY, 0); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); (bins[bin] ??= []).push(g); return g; };
  const paint = (g, c, j) => put('gloss', paintC(g, c), j), steel = (g, c, j) => put('metal', paintC(g, c), j), light = (g, c, j) => put('glow', paintC(g, c), j);
  const both = (fn) => { for (const [s, k] of [[1, 'R'], [-1, 'L']]) fn(s, k, (g) => (s > 0 ? g : K.mirrorX(g))); };

  // ---------- fuselage: fat in the middle, blunt at the front, and the front end opens into a grin
  const zl = L.len, fat = L.fat || 1, S = [
    [-1.28 * zl, 0.2, 0.17, 0.15, 0.06, 2.2], [-1.1 * zl, 0.33, 0.27, 0.24, 0.05, 2.3], [-0.6 * zl, 0.47, 0.36, 0.38, 0.02, 2.2], [0, 0.57, 0.4, 0.5, 0, 2.2],
    [0.55 * zl, 0.63, 0.41, 0.56, 0, 2.2], [1.0 * zl, 0.62, 0.39, 0.51, -0.03, 2.3], [1.32 * zl, 0.55, 0.26, 0.35, -0.1, 2.4], [1.46 * zl, 0.47, 0.13, 0.22, -0.14, 2.5]].map(([z, w, up, dn, cy, e]) => [z, z > -0.7 ? w * fat : w, up, z > -0.7 ? dn * fat : dn, cy, e]);
  const bend = (p, sx, v) => { const f = sstep(0.6, 1, v); p.y += f * 0.15 * sx * sx; p.z += f * (0.2 * (p.y + 0.1) - 0.24 * sx * sx); };
  const body = hull(S, { bend, capB: false, seg: 26, rings: 15 }); const pick = body.clone(); put('hull', body);
  const f = hullPt(S, bend), lip = (u) => f(u, 1);
   // lip: a fat painted rim, then the throat
  { const pts = []; for (let i = 0; i < 64; i++) pts.push(lip(i / 64)); const even = new THREE.CatmullRomCurve3(pts, true, 'centripetal').getSpacedPoints(40).slice(0, -1); steel(K.tube(even, 0.052, 0.062, { closed: true, seg: 6, rings: 39, up: V3(0, 0, 1) }), STEEL); }
  put('glow', K.tint(K.skinGrid(20, 2, (u, v) => { const p = lip(u), k = 1 - 0.35 * v; return V3(p.x * k, mix(p.y, -0.12, 0.35 * v), p.z - 0.5 * v); }, { capB: true }), (x, y, z) => { const q = sstep(0.75 * zl, 1.35 * zl, z); return [mix(0.16, 0.035, q), mix(0.018, 0.015, q), mix(0.03, 0.05, q)]; }));
 
  J('maw', [0, -0.13, 0.99 * zl]); light(K.place(K.ball(0.3, 0.1, 0.05, 12), { p: [0, -0.13, 0.99 * zl], }), '#ff5a2a', 'maw');
  // teeth: a ragged top row with two big fangs, and two tusks below
  const tooth = (u, len, w, down) => { const p = lip(u), g = K.loft([[0, w, w * 0.55, 0, 2.4], [len * 0.45, w * 0.8, w * 0.5, 0, 2.2], [len, w * 0.12, w * 0.12, 0.0, 2]], { seg: 6, rings: 2 }); return K.place(g, { p: [p.x * 0.97, p.y + (down ? 0.01 : -0.01), p.z - 0.01], r: [down ? Math.PI : 0, down ? -p.x * 0.7 : p.x * 0.7, 0] }); };
  for (const [u, len, w] of [[0.5, 0.11, 0.06], [0.44, 0.13, 0.062], [0.56, 0.13, 0.062], [0.375, 0.24, 0.078], [0.625, 0.24, 0.078], [0.325, 0.11, 0.05], [0.675, 0.11, 0.05]]) if (L.turret && u === 0.625) steel(tooth(u, len, w, true), '#ffc23a'); else paint(tooth(u, len, w, true), CREAM);
  for (const u of [0.09, 0.91]) paint(tooth(u, 0.15, 0.062, false), CREAM);

  // ---------- eyes and brows
  { const w = L.eye, e = K.decal(pick, { from: [0.29, 0.242 + 0.378 * zl, 2.1 * zl], dir: [-0.02, -0.42, -1], w, h: w * 0.86, nx: 9, ny: 8, lift: 0.014 }), m = K.mirrorX(e); put('eyes', e); put('eyes', m); }
  both((s, k, S1) => { const ray = (x, y) => { const g = new THREE.Raycaster(V3(x, y + 0.42 * 1.2, 1.2 * zl + 1.2), V3(0, -0.42, -1).normalize()); const me = new THREE.Mesh(pick, new THREE.MeshBasicMaterial({ side: 2 })); const h = g.intersectObject(me)[0]; return h ? h.point : V3(x, y, 1); };
    J('brow' + k, [s * 0.3, 0.33, 1.1 * zl]);
    const lift = L.wide ? 0.05 : 0; paint(S1(K.tube([ray(0.05, 0.16 + lift), ray(0.2, 0.225 + lift), ray(0.36, 0.33 + lift), ray(0.5, 0.42 + lift)].map((p) => p.add(V3(0, 0.015, 0.012))), (v) => 0.085 * Math.pow(Math.sin(Math.PI * (0.16 + v * 0.76)), 0.6), (v) => 0.055 * Math.pow(Math.sin(Math.PI * (0.16 + v * 0.76)), 0.6), { seg: 7, rings: 7, up: V3(0, 1, 0.4) })), team, 'brow' + k); });

  // ---------- cockpit: rim, pilot, bubble
  const c = L.canopy, cz = 0.12, cyo = 0.3, cw = 0.4 * c, cl = 0.62 * c, ch = 0.54 * c, X = (g) => K.place(g, { p: [0, cyo, cz] });
  { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; pts.push(V3(Math.sin(a) * cw, 0.03 + 0.03 * Math.cos(a * 2), Math.cos(a) * cl)); } steel(X(K.tube(pts, 0.05, 0.05, { closed: true, seg: 6, rings: 20 })), STEEL); }
  paint(X(K.place(K.ball(cw * 0.97, 0.1, cl * 0.97, 10), {})), '#1c1838');
  J('canopy', [0, cyo, cz - cl]);
  put('glass', X(K.skinGrid(18, 6, (u, v) => { const a = v * Math.PI / 2, th = u * TAU + Math.PI, r = Math.cos(a) || 1e-4; return V3(Math.sin(th) * cw * Math.pow(r, 0.85), 0.03 + Math.sin(a) * ch, Math.cos(th) * cl * Math.pow(r, 0.85) - Math.sin(a) * 0.08); }, {})), 'canopy');
  // one frame hoop
  { const pts = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push(V3(Math.cos(a) * cw * 0.93, 0.03 + Math.sin(a) * ch * 0.93, -0.24 * c)); } steel(X(K.tube(pts, 0.035, 0.022, { seg: 6, rings: 12, up: V3(0, 0, 1) })), STEEL, 'canopy'); }
  J('pilot', [0, cyo + 0.02, cz + 0.06]); J('head', [0, 0.14 * c, 0], 'pilot');
  const hy = cyo + 0.25 * c, hz = cz + 0.08, hr = 0.18 * c;
  paint(K.place(K.ball(0.19 * c, 0.13 * c, 0.14 * c, 10), { p: [0, cyo + 0.05, cz + 0.05] }), PLUM, 'pilot');
  const headG = K.place(K.ball(hr, hr * 0.96, hr * 0.95, 12), { p: [0, hy, hz] }); put('faces', K.decal(headG, { from: [0, hy, hz + 1], dir: [0, 0, -1], w: hr * 1.72, h: hr * 1.6, lift: 0.01 }), 'head'); paint(headG, '#ffd2ac', 'head');
  { const g = new THREE.SphereGeometry(1, 16, 7, 0, TAU, 0, 1.75); g.scale(hr * 1.14, hr * 1.14, hr * 1.14); g.rotateX(-0.62); paint(K.place(g, { p: [0, hy + 0.01, hz - 0.015] }), team, 'head'); }
  both((s, k, S1) => paint(S1(K.place(K.loft([[0, 0.055, 0.035, 0, 2], [0.07, 0.04, 0.028, 0, 2], [0.13, 0.006, 0.006, 0, 2]], { seg: 6, rings: 3 }), { p: [hr * 0.6, hy + hr * 0.86, hz - 0.04], r: [-0.2, 0, -0.42], s: c })), team, 'head'));
  paint(K.place(new THREE.TorusGeometry(0.115 * c, 0.045 * c, 6, 14), { p: [0, cyo + 0.1 * c, cz + 0.06], r: [Math.PI / 2, 0, 0] }), CREAM, 'pilot');
  // spine fairing behind the canopy
  put('hull', hull([[-1.15 * zl, 0.05, 0.05, 0.1, 0.24, 2], [-0.8 * zl, 0.15, 0.17, 0.1, 0.27, 2], [-0.45, 0.25, 0.27, 0.1, 0.3, 2], [-0.3, 0.27, 0.27, 0.1, 0.3, 2]], { seg: 12, rings: 5 })); { const uv = bins.hull.at(-1).attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 0.22 + uv.getY(i) * 0.18); }

  // ---------- wings
  const sp = L.span, WY = [[0.2, -0.04], [0.7, 0.1], [1.02, 0.17], [1.35, 0.1], [1.74, -0.14]].map(([x, y]) => [x > 0.5 ? 0.5 + (x - 0.5) * sp : x, y]), Yx = (x) => atX(WY, x);
  const sx = (x) => (x > 0.5 ? 0.5 + (x - 0.5) * sp : x), P = (x, z, dy = 0) => V3(sx(x), Yx(sx(x)) + dy, z);
  const thick = (x) => mix(0.135, 0.05, sstep(0.3, 1.75, x));
  both((s, k, S1) => {
    J('wing' + k, [s * 0.5, 0, 0]); const wj = 'wing' + k;
    const LE = (v) => { const [x, z] = spline([[0.3, 0.66], [0.62, 0.68], [0.98, 0.6], [1.32, 0.14], [1.7, -0.56]], v); return P(x, z); };
    const HE = (v) => { const x = mix(0.3, 1.66, v); return P(x, mix(-0.42, -0.62, v)); };
    const wing = slab(LE, HE, UP, (v) => thick(mix(0.3, 1.7, v)), { rings: 9, seg: 10, tail: 0.6 });
    { const p = wing.attributes.position, uv = wing.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2 + 0.5); }
    const w2 = S1(wing); const under = w2.clone(); put('wing', K.tint(w2, (x, y, z, nx, ny) => mix(0.62, 1, sstep(-0.5, 0.3, ny))), wj);
    // arm along the front edge, and three fingers
    const arm = []; for (let i = 0; i <= 8; i++) { const q = LE(i / 8); arm.push(q); } arm.push(P(1.78, -0.74));
    paint(S1(K.tube(arm, (v) => mix(0.085, 0.03, v * v), (v) => mix(0.165, 0.05, v), { seg: 8, rings: 12 })), PLUM, wj);
    const cusp = [[0.5, -0.86], [1.0, -1.06], [1.46, -0.98], [1.74, -0.7]], root = [[0.42, 0.1], [0.95, 0.45], [1.06, 0.4], [1.3, 0.1]];
    cusp.slice(0, 3).forEach((e, i) => { const r = root[i], pts = []; for (let j = 0; j <= 5; j++) { const t = j / 5; pts.push(P(mix(r[0], e[0], t) + Math.sin(t * Math.PI) * 0.04, mix(r[1], e[1] - 0.07, t))); } paint(S1(K.tube(pts, (v) => 0.048 * (1 - 0.75 * v ** 3), (v) => mix(thick(r[0]) + 0.02, 0.055, sstep(0, 0.75, v)) * (1 - 0.7 * v ** 6) * sstep(-0.12, 0.12, v), { seg: 6, rings: 7 })), PLUM, wj); });
    paint(S1(K.place(K.ball(0.19, 0.22, 0.56, 9), { p: [0.55 * fat, 0.0, 0.32] })), PLUM); // shoulder: the wing grows out of the body
    // webbing = flaps, one between each pair of fingers
    for (let i = 0; i < 3; i++) {
      const a = cusp[i], b = cusp[i + 1], hA = (t) => { const u = (h) => { const r = root[Math.min(i + h, 2)], e = cusp[i + h], zz = -0.45 - 0.0; if (i + h === 3) return [1.7, -0.6]; const q = (zz - r[1]) / (e[1] - 0.07 - r[1]); return [mix(r[0], e[0], q) + Math.sin(q * Math.PI) * 0.04, zz]; }; const p = u(0), q = u(1); return P(mix(p[0], q[0], t), mix(p[1], q[1], t)); };
      const TE = (t) => { const q = 4 * t * (1 - t); return P(mix(a[0], b[0], t), mix(a[1], b[1], t) + 0.17 * Math.pow(q, 0.8)); };
      const n = 'flap' + (i + 1) + k, hp = hA(0.5); J(n, [s * hp.x - s * 0.5, hp.y, hp.z], wj);
      const fl = slab(hA, TE, UP, () => 0.05, { rings: 6, seg: 7, tail: 0.4 }); { const uv = fl.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setXY(q, 0.5, 0.05); }
      put('wing', K.tint(S1(fl), (x, y, z, nx, ny) => mix(0.55, 0.84, sstep(-0.5, 0.3, ny))), n);
    }
    // badge on top of the wing
    put('badge', K.decal(under, { from: [s * sx(0.76), 2, 0.12], dir: [0, -1, 0], w: 0.4, h: 0.4, roll: Math.PI, lift: 0.006, nx: 6, ny: 6 }), wj);
    // ---------- laser cannon under the wrist
    const gx = sx(0.88), gy = Yx(gx) - 0.15;
    put('hull', K.place(hull([[-0.42, 0.04, 0.04, 0.04, 0, 2], [-0.2, 0.11, 0.12, 0.1, 0, 2], [0.3, 0.145, 0.15, 0.14, 0, 2.2], [0.68, 0.135, 0.13, 0.13, 0, 2.2], [0.76, 0.1, 0.1, 0.1, 0, 2.1]], { seg: 12, rings: 6 }), { p: [s * gx, gy, 0.05] }), wj);
    J('gun' + k, [s * gx - s * 0.5, gy, 0.8], wj);
    const bar = (dx, dy, r) => { steel(K.place(K.lathe([[r * 0.85, -0.08, 1], [r * 0.85, 0.16, 1], [r * 1.12, 0.19, 1], [r * 1.28, 0.38, 1], [r * 1.08, 0.42, 1], [r * 0.78, 0.4, 1], [r * 0.7, 0.33]], { seg: 14, smoothing: 1 }), { p: [s * gx + dx, gy + dy, 0.8], r: [Math.PI / 2, 0, 0] }), STEEL, 'gun' + k); light(K.place(K.ball(r * 0.62, r * 0.62, 0.02, 8), { p: [s * gx + dx, gy + dy, 1.14] }), HOT, 'gun' + k); };
    if (L.barrels === 2) { bar(-0.085, 0, 0.066); bar(0.085, 0, 0.066); } else bar(0, 0, 0.098 * (L.gun || 1));
    J('flash' + k, [0, 0, 0.44], 'gun' + k); M.J['flash' + k].userData.rest.s.setScalar(0.001);
    const star = []; for (let i = 0; i < 12; i++) { const r = i % 2 ? 0.1 : 0.25, a = i / 12 * TAU; star.push([Math.cos(a) * r, Math.sin(a) * r]); }
    light(K.place(K.extrude(star, 0.04, { bevel: 0 }), { p: [s * gx, gy, 1.3] }), HOT, 'flash' + k); light(K.place(K.ball(0.09, 0.09, 0.26, 7), { p: [s * gx, gy, 1.36] }), '#fff6c8', 'flash' + k);
    M.socket('muzzle' + k, 'gun' + k, [0, 0, 0.45]);
  });

  // ---------- engines, tails
  const E = L.engines === 1 ? [[0, 0.02, 1.25, 0.3]] : [[0.34, 0, 1.1, 0.25]];
  const bell = (x, y, z, r, n, parent = 'vis', px = 0) => {
    steel(K.place(K.lathe([[r * 0.7, 0.12], [r * 0.82, 0.02, 1], [r * 0.84, -0.06], [r * 1.12, -0.3], [r * 1.18, -0.36, 1], [r * 1.04, -0.38, 1], [r * 0.86, -0.22], [r * 0.6, -0.12], [0, -0.1]], { seg: 14, smoothing: 1 }), { p: [x, y, z], r: [Math.PI / 2, 0, 0] }), STEEL, parent);
    light(K.place(K.ball(r * 0.78, r * 0.78, 0.05, 9), { p: [x, y, z - 0.2] }), '#ff7a24', parent);
    J(n, [x - px, y, z - 0.24], parent);
    put('glow', K.place(K.gradY(K.lathe([[0, -0.66], [r * 0.22, -0.5], [r * 0.46, -0.32], [r * 0.66, -0.14], [r * 0.7, -0.03], [r * 0.6, 0.03]], { seg: 10, smoothing: 1 }), -0.6, 0.02, '#ff6a1e', '#fff0a0'), { p: [x, y, z - 0.22], r: [Math.PI / 2, 0, 0] }), n);
  };
  if (L.engines === 1) bell(0, 0.05, -1.2 * zl, 0.29, 'thrust');
  else both((s, k) => { put('hull', hull([[-1.2 * zl, 0.21, 0.21, 0.21, 0, 2], [-1.0 * zl, 0.265, 0.265, 0.265, 0, 2], [-0.6 * zl, 0.27, 0.27, 0.27, -0.01, 2.1], [-0.1, 0.18, 0.18, 0.2, -0.05, 2], [0.2, 0.05, 0.05, 0.05, -0.08, 2]], { seg: 13, rings: 5, x: s * 0.36 })); bell(s * 0.36, 0, -1.2 * zl, 0.25, 'thrust' + k); });
  both((s, k, S1) => { // tails that are also ears
    const h = 0.78 * L.fin, bx = L.engines === 1 ? 0.24 : 0.4, by = L.engines === 1 ? 0.14 : 0.16, zz = -0.86 * zl, lean = (v) => bx + 0.42 * v - 0.2 * v * v, py = (v) => by + h * v;
    const lead = (v) => zz + 0.44 - 0.22 * v - 0.82 * Math.pow(v, 2.6), hinge = (v) => zz - 0.2 - 0.38 * v, tr = (v) => zz - 0.4 - 0.36 * v;
    const N = () => V3(1, -0.25, 0).normalize();
    paint(S1(slab((v) => V3(lean(v), py(v), lead(v)), (v) => V3(lean(v), py(v), Math.min(hinge(v), lead(v) - 0.03)), N, (v) => 0.105 * Math.pow(1 - v, 0.55) + 0.006, { rings: 8, seg: 8, tail: 0.6 })), PLUM);
    J('rudder' + k, [s * lean(0.4), py(0.4), hinge(0.4)]);
    paint(S1(slab((v) => { const q = 0.1 + v * 0.72; return V3(lean(q), py(q), hinge(q) + 0.03); }, (v) => { const q = 0.1 + v * 0.72; return V3(lean(q), py(q), mix(tr(q) - 0.06, hinge(q) - 0.02, v ** 3)); }, N, (v) => 0.055 * (1 - v * 0.5), { rings: 5, seg: 8 })), team, 'rudder' + k);
  });

  if (L.engines === 4) both((s, k) => { // the extra pair hangs under the outer wings
    const x = s * sx(1.27), y = Yx(sx(1.27)) - 0.15; put('hull', hull([[-0.72, 0.17, 0.17, 0.17, 0, 2], [-0.5, 0.215, 0.215, 0.215, 0, 2], [-0.1, 0.215, 0.215, 0.215, 0, 2], [0.24, 0.13, 0.13, 0.13, 0, 2], [0.36, 0.03, 0.03, 0.03, 0, 2]], { seg: 14, rings: 8 }).translate(x, y, 0), 'wing' + k); bell(x, y, -0.72, 0.2, 'thrustOuter' + k, 'wing' + k, s * 0.5); });
  if (L.turret) { // back turret with twin barrels, high enough to fire over the canopy
    const ty = 0.62, tz = -0.68; steel(K.place(K.lathe([[0.3, -0.16], [0.3, -0.02, 1], [0.24, 0.02, 1]], { seg: 18, smoothing: 1 }), { p: [0, ty, tz] }), STEEL_D); J('turret', [0, ty, tz]);
    paint(K.place(K.ball(0.25, 0.23, 0.25, 16), { p: [0, ty + 0.04, tz] }), team, 'turret'); J('turretGuns', [0, 0.12, 0.08], 'turret');
    for (const x of [-0.1, 0.1]) steel(K.place(K.lathe([[0.045, 0], [0.045, 0.34, 1], [0.07, 0.37, 1], [0.07, 0.48, 1], [0.035, 0.49, 1], [0, 0.44]], { seg: 10, smoothing: 1 }), { p: [x, ty + 0.12, tz + 0.1], r: [Math.PI / 2 - 0.3, 0, 0] }), STEEL, 'turretGuns');
    M.socket('turretMuzzle', 'turretGuns', [0, 0.15, 0.5]);
  }
  // tucked-up feet, each with two hooked claws
  both((s, k, S1) => { J('foot' + k, [s * 0.24, -0.4 * fat, -0.3]); paint(S1(K.tube([V3(0.22, -0.36 * fat, -0.42), V3(0.24, -0.48 * fat, -0.3), V3(0.25, -0.53 * fat, -0.12)], (v) => 0.1 - 0.03 * v, (v) => 0.075 - 0.02 * v, { seg: 7, rings: 4 })), PLUM, 'foot' + k);
    for (const x of [0.2, 0.3]) paint(S1(K.tube([V3(x, -0.52 * fat, -0.17), V3(x, -0.57 * fat, -0.03), V3(x, -0.53 * fat, 0.07)], (v) => 0.034 * (1 - v * 0.8), (v) => 0.036 * (1 - v * 0.8), { seg: 5, rings: 3 })), CREAM, 'foot' + k); });

  // ---------- smoke for the hit animation, tucked inside until needed
  for (let i = 0; i < 4; i++) { J('puff' + i, [0, 0.1, -0.7], 'vis'); M.J['puff' + i].userData.rest.s.setScalar(0.001); const g = K.lumpy(K.ball(0.24, 0.22, 0.24, 8), (v) => v.multiplyScalar(1 + 0.07 * Math.sin(v.x * 17 + i) * Math.cos(v.y * 15) + 0.06 * Math.sin(v.z * 18))); put('smoke', K.place(paintC(g, i % 2 ? '#d2cce0' : '#bab4cd'), { p: [0, 0.1, -0.7] }), 'puff' + i); }

  const MAT = { hull: K.mat('#ffffff', { finish: 'gloss', map: hullMap(team) }), wing: K.mat(team, { finish: 'gloss', map: wingMap() }), gloss: K.mat('#ffffff', { finish: 'gloss' }), metal: K.mat('#ffffff', { finish: 'metal' }), glow: K.glow('#ffffff'), smoke: K.mat('#ffffff', { finish: 'matte' }),
    eyes: K.glow('#ffffff', { map: lampEye(0, L.wide), transparent: true, depthWrite: false }), faces: K.stickerMat(pilotFace(0)), badge: K.stickerMat(badge()), glass: K.mat('#ffffff', { finish: 'gloss', map: glassMap(), transparent: true, depthWrite: false, env: 0.12 }) };
  for (const b in bins) { const m = M.skin(K.merge(bins[b]), MAT[b], names, { name: b, shadow: b !== 'glow' && b !== 'glass' }); M[b] = m; m.updateWorldMatrix = fresh; if (b === 'glass') m.renderOrder = 3; }
  M.wide = L.wide; for (const n in M.J) { const q = M.J[n].userData.rest; if (q) M.J[n].scale.copy(q.s); }
  return M.bake();
}

// ---------- movement. Everything is a pure function of t
const bump = (t, a, b, c, d) => sstep(a, b, t) * (1 - sstep(c, d, t)); // 0, up to 1 between a and b, back to 0 between c and d
function animate(group, t, { anim = 'cruise' } = {}) {
  const M = group.userData.model, J = M.rest(), W = K.wave; let eye = 0, face = 0;
  const wings = (up, lag) => { for (const [s, k] of [[1, 'R'], [-1, 'L']]) { J['wing' + k].rotation.z = s * up; for (let i = 1; i <= 3; i++) J[`flap${i}${k}`].rotation.x += lag(i, s); } };
  const flame = (long, wide = 1) => { for (const n in J) if (n.startsWith('thrust')) { const f = 0.12 * Math.sin(t * 41 + n.length * 3 + (n.endsWith('L') ? 1.7 : 0)) + 0.07 * Math.sin(t * 67); J[n].scale.set(wide * (1 - f * 0.3), wide * (1 - f * 0.3), long * (1 + f)); } };
  const v = J.vis;
  // shared idle life: hanging in the air on slow bat beats, webbing trailing a little behind the wings
  const beat = (k = 1) => { v.position.y += 0.05 * k * W(t, 0.5); v.rotation.x += 0.03 * k * W(t, 0.5, 0.2); v.rotation.z += 0.035 * k * W(t, 0.25, 0.1); wings(0.075 * k * W(t, 0.5, 0.45), (i, s) => 0.15 * k * W(t, 0.5, 0.2 - i * 0.07) + s * 0.07 * k * W(t, 0.25, 0.1)); };
  const maw = (k) => J.maw.scale.set(k, k, 1); for (const k of 'LR') J['foot' + k].rotation.x = 0.06 * W(t, 0.5, 0.6);

  if (anim === 'attack') { // rears back, narrows its eyes, then lunges and fires left, right, left, right
    const u = t % 2.4, wind = bump(u, 0, 0.42, 0.44, 0.6), fire = bump(u, 0.46, 0.62, 1.55, 2.1); beat(0.35); eye = u > 0.3 && u < 1.7 ? 3 : 0;
    v.position.z += -0.28 * wind + 0.24 * fire; v.position.y += 0.1 * wind - 0.04 * fire; v.rotation.x += -0.2 * wind + 0.09 * fire; const w = 0.3 * wind - 0.12 * fire; wings(J.wingR.rotation.z + w, (i) => -0.25 * wind + 0.12 * fire);
    let kick = 0; for (let i = 0; i < 4; i++) { const q = u - (0.62 + i * 0.24), k = i % 2 ? 'R' : 'L', s = i % 2 ? 1 : -1; if (q < 0 || q > 0.42) continue; const rec = q < 0.03 ? q / 0.03 : Math.exp(-(q - 0.03) * 11); J['gun' + k].position.z -= 0.17 * rec; const f = q < 0.13 ? Math.sin((q / 0.13) * Math.PI * 0.8 + 0.4) : 0; if (f > 0.02) { J['flash' + k].scale.setScalar(Math.max(0.001, 1.25 * f)); J['flash' + k].rotation.z = i * 0.9; } v.rotation.y += -s * 0.05 * rec; kick += rec; if (J.turretGuns) J.turretGuns.position.z -= 0.08 * rec; }
    v.position.z -= 0.05 * kick; maw(1 + 0.25 * fire + 0.12 * kick); J.browL.position.y -= 0.025 * (wind + fire); J.browR.position.y -= 0.025 * (wind + fire);
    J.pilot.rotation.x = -0.16 * wind + 0.26 * fire - 0.06 * kick; J.head.rotation.x = 0.1 * fire; flame(1 - 0.35 * wind + 0.75 * fire, 1 + 0.12 * fire);
  } else if (anim === 'bank') { // peels off one way, then the other: a small dip against the turn first, then a held lean
    const u = (t % 5) / 5, side = u < 0.5 ? 1 : -1, q = (u % 0.5) * 2, lean = side * (bump(q, 0.14, 0.4, 0.68, 0.96) - 0.13 * bump(q, 0, 0.09, 0.1, 0.22)), late = side * bump(q, 0.2, 0.5, 0.74, 1); beat(0.4);
    v.rotation.z += -0.95 * lean; v.rotation.y += 0.32 * lean; v.rotation.x -= 0.12 * Math.abs(lean); v.position.x += 0.18 * lean; wings(0.12 * Math.abs(lean), (i, s) => s * 0.42 * (lean - late * 0.55));
    for (const k of 'LR') J['rudder' + k].rotation.y = -0.38 * (lean - late * 0.4); J.pilot.rotation.z = 0.3 * late; J.head.rotation.z = 0.22 * late; J.head.rotation.y = 0.5 * lean; flame(1.15 + 0.4 * Math.abs(lean));
  } else if (anim === 'hit') { // knocked sideways, rattles, coughs smoke, shakes it off
    const u = t % 2, j = K.jelly(u, 3.2, 3), sh = Math.exp(-u * 2.6), daze = u < 1.25; beat(0.3); eye = u < 0.1 || (u > 1.25 && u < 1.42) ? 1 : daze ? 4 : 0; face = daze ? 4 : 0;
    v.rotation.z += 0.42 * Math.exp(-u * 3) * Math.sin(u * 11) + 0.03 * sh * Math.sin(u * 70); v.rotation.y += 0.16 * sh * Math.sin(u * 9 + 0.6); v.rotation.x += 0.16 * bump(u, 0, 0.18, 0.4, 1.3); v.position.y -= 0.2 * bump(u, 0, 0.2, 0.45, 1.5); v.position.x += 0.035 * sh * Math.sin(u * 60); v.position.z -= 0.16 * bump(u, 0, 0.06, 0.1, 0.8);
    wings(-0.22 * j * sstep(0, 0.05, u), (i, s) => 0.3 * sh * Math.sin(u * 24 + i + s)); J.flap2R.rotation.x -= 0.7 * bump(u, 0.02, 0.1, 1.2, 1.5) * (1 + 0.2 * Math.sin(u * 30));
    for (const [s, k] of [[1, 'R'], [-1, 'L']]) { J['rudder' + k].rotation.y = 0.4 * sh * Math.sin(u * 22 + s); J['foot' + k].rotation.x = 0.7 * bump(u, 0, 0.12, 0.6, 1.3); J['brow' + k].position.y += 0.05 * bump(u, 0, 0.06, 0.9, 1.3); }
    J.head.rotation.z = 0.35 * sh * Math.sin(u * 13); J.head.rotation.x = 0.25 * j; J.pilot.position.y -= 0.03 * sh; flame(0.35 + 0.65 * sstep(0.5, 1.6, u) + 0.3 * Math.max(0, Math.sin(u * 19)) * sh); maw(1 - 0.5 * sh);
    for (let i = 0; i < 4; i++) { const q = (t + i * 0.25) % 1, p = J['puff' + i], x = [0.3, -0.34, 0.12, -0.1][i]; p.position.set(x + 0.14 * Math.sin(q * 5 + i), 0.16 + q * 0.85, -0.75 - q * 0.75); p.scale.setScalar(Math.max(0.001, (0.35 + 0.95 * q) * (1 - sstep(0.62, 1, q)) * sstep(0, 0.12, q) * 1.45)); p.rotation.set(q * 2, i, q * 1.4); }
  } else if (anim === 'bounced') { // Pip lands on the canopy: the whole craft dips, wings fly up, the pilot is rattled
    const u = t % 1.6, j = K.jelly(u, 2.4, 3.6), on = sstep(0, 0.06, u), d = j * on; beat(0.3); eye = u < 0.34 ? 1 : u < 0.95 ? 4 : 0; face = u < 0.9 ? 4 : 0;
    v.position.y -= 0.26 * d; v.scale.set(1 + 0.07 * d, 1 - 0.12 * d, 1 + 0.05 * d); v.rotation.x += 0.07 * d; wings(0.34 * d, (i) => -0.4 * K.jelly(u - 0.05 * i, 2.4, 3.6));
    J.canopy.rotation.x = -0.22 * Math.max(0, K.jelly(u - 0.16, 2.2, 3.4)); J.pilot.scale.set(1 + 0.14 * d, 1 - 0.24 * d, 1 + 0.14 * d); J.head.position.y -= 0.03 * d; J.head.rotation.z = 0.2 * K.jelly(u - 0.1, 3, 3); for (const [s, k] of [[1, 'R'], [-1, 'L']]) { J['rudder' + k].rotation.y = s * 0.35 * d; J['foot' + k].rotation.x = 0.7 * Math.max(0, d); J['brow' + k].position.y += 0.05 * Math.max(0, d); } flame(1 - 0.4 * d);
  } else { beat(); const b = t % 3.7; if (b > 3.5 && b < 3.62) eye = 1; const g = W(t, 0.16), look = Math.sign(g) * sstep(0.35, 0.75, Math.abs(g)); J.head.rotation.y = 0.5 * look; J.head.rotation.z = -0.08 * look; J.pilot.rotation.z = -0.06 * W(t, 0.25, 0.05); for (const k of 'LR') J['rudder' + k].rotation.y = 0.14 * W(t, 0.25, -0.05); flame(1); maw(1 + 0.05 * W(t, 1)); }
  if (J.turret) J.turret.rotation.y = anim === 'cruise' ? 0.55 * W(t, 0.13) : 0.12 * W(t, 0.5);
  M.eyes.material.map = lampEye(eye, M.wide); M.faces.material.map = pilotFace(face);
}

const hitbox = (o = {}) => { const L = LOOK[o.size] || LOOK.m, f = L.fat || 1, k = L.len, sp = L.span; return [
  { type: 'box', size: [1.16 * f, 0.88 * f, 2.55 * k], pos: [0, CY + 0.39 - 0.88 * f, 0.1 * k], bouncy: true, note: 'fuselage and nose' },
  { type: 'sphere', size: [0.44 * L.canopy], pos: [0, CY + 0.41, 0.1], bouncy: true, note: 'glass canopy: landing here bounces Pip' },
  ...[-1, 1].map((s) => ({ type: 'box', size: [1.1 * sp, 0.3, 1.25], pos: [s * (0.58 + 0.55 * sp), CY - 0.1, -0.15], bouncy: true, note: 'wing' })),
  { type: 'box', size: [L.engines === 1 ? 0.7 : 1.2, 0.5, 0.75], pos: [0, CY - 0.25, -1.27 * k], note: 'engines (the flames do not count)' },
  { type: 'box', size: [L.engines === 1 ? 0.95 : 1.3, 0.65 * L.fin, 0.6], pos: [0, CY + 0.25, -1.1 * k], note: 'tails' }]; };

export default {
  id: 'dogfight_raider', label: 'Raider Fighter', family: 'Enemies', build, animate, hitbox, ground: 'none',
  blurb: 'The flat black dart is now a fat toy jet that is half bat: a grinning air intake, glaring headlamp eyes, bat wings and twin tails that look like ears, with a masked pilot under the glass. The dark body, team-coloured swept wings and twin tails stayed.',
  anims: ['cruise', 'attack', 'bank', 'hit', 'bounced'],
  sizes: {
    s: { scale: 0.6, label: 'Tiny Raider', note: 'A stubby scout with one big engine, thin guns, short wings, an oversized canopy and wide, over-keen eyes. Could turn tighter and give up sooner.' },
    l: { scale: 1.6, label: 'Big Raider', note: 'Double-barrelled cannons, longer wings and taller tails.' },
    xl: { scale: 2.5, label: 'Huge Raider', note: 'A gunship: four engines, a wider belly, double-barrelled cannons, a turning gun turret on its back and one gold fang. Could fly slower and let the turret fire at whoever is chasing it.' },
  },
  variants: [{ label: 'Red', opts: { color: '#e2383f' } }, { label: 'Gold', opts: { color: '#f4b01e' } }, { label: 'Purple', opts: { color: '#a552ea' } }, { label: 'Green', opts: { color: '#3db54a' } }],
  bounce: 'The whole craft dips, its wings fly up, the canopy lid rattles and the pilot is squashed into the seat.',
  notes: 'It flies: the middle of the aircraft is 1 m above y = 0 (times the size scale), so there is no contact with the ground and it is shown with none. '
    + 'Joint "vis" (at that middle) is the one to roll and pitch for banking, as before; positive z rotation lifts its +X wing. The old "thrust" is now "thrustL" and "thrustR" ("thrust" on the Tiny Raider, plus "thrustOuterL/R" on the Huge Raider): stretch z to boost. '
    + 'Control surfaces: flap1L..flap3L, flap1R..flap3R (x rotation, positive = trailing edge up), rudderL/R (y). wingL/R flex on z. gunL/R slide back on -z for recoil, flashL/R scale from almost 0 to 1 for the muzzle flash. '
    + 'Fire bolts from the sockets muzzleL and muzzleR (0.88 m either side; the old code used 0.7 m) and, on the Huge Raider, turretMuzzle; joints turret (y) and turretGuns (x) aim it. pilot, head, canopy, browL/R, maw and footL/R are for expression. '
    + 'opts.color recolours wings, brows, spine, tails and helmet; the dark body, steel and cream never change. The puffs are only for the hit animation. '
    + 'Landing on it: the old fighter could not be stomped and did no contact damage; "bounced" is there if Pip may now bounce off it.',
};
